import { Bundle, ZObject } from 'zapier-platform-core';

export const BASE_V1 = 'https://www.taskade.com/api/v1';
export const BASE_V2 = 'https://www.taskade.com/api/v2';

/** Rows to ask for on each page of a page-numbered list. It is the default of `GET /me/projects`. */
export const PAGE_SIZE = 100;

/**
 * The most pages that the app reads from one page-numbered list (2,000 rows at
 * PAGE_SIZE). A response that ignores the `page` parameter returns the same
 * full page every time, and this bound stops the app from asking forever.
 */
export const MAX_PAGES = 20;

export interface ApiResponse {
  ok?: boolean;
  message?: string;
  item?: Record<string, unknown>;
  items?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

interface RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  /** A path relative to the API base (e.g. `/projects/123/tasks`) or a full URL. */
  path: string;
  version?: 'v1' | 'v2';
  body?: unknown;
  params?: Record<string, string | undefined>;
  skipThrowForStatus?: boolean;
}

/**
 * Single Taskade request helper used by every create/search. Mirrors the auth +
 * header pattern already used in creates/createTask.ts so behaviour is identical.
 */
export const request = async (z: ZObject, bundle: Bundle, opts: RequestOptions) => {
  const base = opts.version === 'v2' ? BASE_V2 : BASE_V1;
  const url = opts.path.startsWith('http') ? opts.path : `${base}${opts.path}`;
  return z.request({
    url,
    method: opts.method,
    headers: {
      Accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${bundle.authData.access_token}`,
    },
    params: opts.params,
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
    ...(opts.skipThrowForStatus ? { skipThrowForStatus: true } : {}),
  });
};

/**
 * Turns the dropdown page that Zapier sends (`bundle.meta.page`, 0 for the
 * first page) into the `page` (1 for the first page) and `limit` parameters of
 * a page-numbered Taskade list. Returns null at MAX_PAGES and after it, so the
 * caller returns no rows and Zapier stops asking for more.
 */
export const dropdownPageParams = (bundle: Bundle): { limit: string; page: string } | null => {
  const page = Number(bundle.meta?.page ?? 0);
  if (!Number.isInteger(page) || page < 0 || page >= MAX_PAGES) {
    return null;
  }
  return { limit: String(PAGE_SIZE), page: String(page + 1) };
};

/**
 * Reads every page of a page-numbered Taskade list. It stops at the first page
 * with fewer than PAGE_SIZE rows, or after MAX_PAGES pages.
 */
export const listAllPages = async (z: ZObject, bundle: Bundle, path: string) => {
  const items: Array<Record<string, unknown>> = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await request(z, bundle, {
      method: 'GET',
      path,
      params: { limit: String(PAGE_SIZE), page: String(page) },
    });
    const pageItems = parseOk(z, response.json).items ?? [];
    items.push(...pageItems);
    if (pageItems.length < PAGE_SIZE) {
      break;
    }
  }
  return items;
};

/** Rows to ask for on each page of the task list. It is the largest `limit` of `GET /projects/{projectId}/tasks`. */
export const TASK_PAGE_SIZE = 1000;

/** A position in a cursor list: the first row of the list, and the last row that the user has. */
interface CursorPosition {
  firstId?: string;
  after?: string;
}

/**
 * Reads the position of a dropdown on a cursor list (tasks or blocks) when
 * the user clicks "Load more". A Zap can have more than one dropdown on the
 * same list (Move Task has two task fields), and these dropdowns can share
 * one cursor. Each dropdown stores `<list>:<projectId>:<page>:<firstId>:<lastId>`,
 * with each part URL-encoded, so an ID with a colon keeps its place. The cursor
 * is used only when it holds the same list and project, and the page just
 * before the page that Zapier asks for. Any other cursor belongs to another
 * dropdown. Returns null when there is nothing more to show: Zapier then stops.
 */
export const readDropdownCursor = async (
  z: ZObject,
  bundle: Bundle,
  list: 'tasks' | 'blocks',
  projectId: string,
): Promise<CursorPosition | null> => {
  const page = Number(bundle.meta?.page ?? 0);
  if (page === 0) {
    return {};
  }
  if (!Number.isInteger(page) || page < 0 || page >= MAX_PAGES) {
    return null;
  }
  const parts = (await z.cursor.get() ?? '').split(':').map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return '';
    }
  });
  if (parts.length !== 5) {
    return null;
  }
  const [storedList, storedProjectId, storedPage, firstId, after] = parts;
  if (storedList !== list || storedProjectId !== projectId || storedPage !== String(page - 1)) {
    return null;
  }
  return firstId && after ? { firstId, after } : null;
};

/**
 * Stores the cursor for the next "Load more" and returns the rows to show. A
 * page whose first row is a row of the cursor holds rows that the user has
 * already seen (for example, after a task was deleted): it shows no rows.
 * After the last page, the cursor is cleared.
 */
export const nextDropdownPage = async <T extends { id: string }>(
  z: ZObject,
  bundle: Bundle,
  list: 'tasks' | 'blocks',
  projectId: string,
  position: CursorPosition,
  items: T[],
  options: { hasMore: boolean; next?: string },
): Promise<T[]> => {
  if (items.length > 0 && (items[0].id === position.firstId || items[0].id === position.after)) {
    await z.cursor.set('');
    return [];
  }
  const page = Number(bundle.meta?.page ?? 0);
  const firstId = position.firstId ?? items[0]?.id;
  const next = options.next ?? items[items.length - 1]?.id;
  await z.cursor.set(
    options.hasMore && firstId && next
      ? [list, projectId, String(page), firstId, next].map(encodeURIComponent).join(':')
      : '',
  );
  return items;
};

/** Throws the Taskade error message when the API returns `{ ok: false }`, else returns the body. */
export const parseOk = (z: ZObject, data: ApiResponse): ApiResponse => {
  if (data && data.ok === false) {
    throw new z.errors.Error(data.message || 'Taskade API request failed', 'invalid_input', 400);
  }
  return data;
};
