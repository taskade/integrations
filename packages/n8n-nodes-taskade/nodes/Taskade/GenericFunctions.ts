import type {
  IDataObject,
  IExecuteFunctions,
  IHookFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  ILoadOptionsFunctions,
  JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const TASKADE_API_BASE_URL = 'https://www.taskade.com/api/v2';

type TaskadeContext = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

/** The credential type that the node's "Authentication" parameter selects. */
function getCredentialType(context: TaskadeContext): string {
  // Only the execute context takes an item index. Hook and load-options contexts read the node directly.
  const authentication =
    'getInputData' in context
      ? context.getNodeParameter('authentication', 0, 'accessToken')
      : context.getNodeParameter('authentication', 'accessToken');
  return authentication === 'oAuth2' ? 'taskadeOAuth2Api' : 'taskadeApi';
}

/**
 * Sends one request to the Taskade Public API v2.
 *
 * Every v2 operation is a POST with a JSON body and returns an ok-discriminated
 * envelope: `{ ok: true, ... }` on success, `{ ok: false, code, message }` on error.
 */
export async function taskadeApiRequest(
  this: TaskadeContext,
  endpoint: string,
  body: IDataObject = {},
  method: IHttpRequestMethods = 'POST',
): Promise<IDataObject> {
  const options: IHttpRequestOptions = {
    method,
    url: `${TASKADE_API_BASE_URL}${endpoint}`,
    headers: { Accept: 'application/json' },
    json: true,
  };
  if (method !== 'GET' && method !== 'DELETE') {
    options.body = body;
  }

  let response: IDataObject;
  try {
    response = (await this.helpers.httpRequestWithAuthentication.call(
      this,
      getCredentialType(this),
      options,
    )) as IDataObject;
  } catch (error) {
    const apiError = new NodeApiError(this.getNode(), error as JsonObject);
    // For a non-2xx response, n8n sets a generic status text as the message
    // ("Payment required - ...") and keeps the Taskade message only in the
    // description. Show the Taskade message, for example "Webhooks require a Pro plan or higher."
    if (typeof apiError.description === 'string' && apiError.description !== '') {
      apiError.message = apiError.description;
    }
    throw apiError;
  }

  if (response?.ok === false) {
    throw new NodeApiError(this.getNode(), response as JsonObject, {
      message: String(response.message ?? 'The Taskade API rejected the request'),
    });
  }
  return response;
}

/**
 * The most pages that one list call reads (10,000 rows at 100 rows a page).
 * A list call also stops when a page repeats the previous page, because then
 * the API ignored `page` or `after`.
 */
export const MAX_PAGES = 100;

/**
 * Collects every item of a cursor-paginated v2 list (`listTasks`), or stops at `limit`,
 * after MAX_PAGES pages, or when a page ends on the cursor that it was asked for.
 * The cursor is the ID of the last item on the previous page.
 */
export async function taskadeApiRequestCursorItems(
  this: IExecuteFunctions | ILoadOptionsFunctions,
  endpoint: string,
  body: IDataObject,
  limit?: number,
): Promise<IDataObject[]> {
  const pageSize = 100;
  const items: IDataObject[] = [];
  let after: string | undefined;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await taskadeApiRequest.call(this, endpoint, {
      ...body,
      limit: pageSize,
      ...(after === undefined ? {} : { after }),
    });
    const pageItems = (response.items as IDataObject[] | undefined) ?? [];
    const cursor = pageItems.length > 0 ? String(pageItems[pageItems.length - 1].id) : undefined;
    if (after !== undefined && cursor === after) {
      // The API ignored `after` and sent the previous page again.
      return items;
    }
    items.push(...pageItems);
    if (limit !== undefined && items.length >= limit) {
      return items.slice(0, limit);
    }
    if (pageItems.length < pageSize) {
      return items;
    }
    after = cursor;
  }
  return items;
}

/**
 * Collects every item of a page-numbered v2 list (`listMyProjects`, `listTemplates`),
 * or stops at `limit`, after MAX_PAGES pages, or when a page repeats the previous page.
 */
export async function taskadeApiRequestPagedItems(
  this: IExecuteFunctions | ILoadOptionsFunctions,
  endpoint: string,
  body: IDataObject,
  limit?: number,
): Promise<IDataObject[]> {
  const pageSize = 100;
  const items: IDataObject[] = [];
  let previousPage: string | undefined;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await taskadeApiRequest.call(this, endpoint, {
      ...body,
      limit: pageSize,
      page,
    });
    const pageItems = (response.items as IDataObject[] | undefined) ?? [];
    const pageKey = JSON.stringify(pageItems);
    if (pageItems.length > 0 && pageKey === previousPage) {
      // The API ignored `page` and sent the previous page again.
      return items;
    }
    previousPage = pageKey;
    items.push(...pageItems);
    if (limit !== undefined && items.length >= limit) {
      return items.slice(0, limit);
    }
    if (pageItems.length < pageSize) {
      return items;
    }
  }
  return items;
}

/** Sends a numeric string as a number, because number fields reject a string value. */
export function toFieldValue(raw: string): string | number {
  const trimmed = raw.trim();
  const numeric = Number(trimmed);
  return trimmed !== '' && Number.isFinite(numeric) && String(numeric) === trimmed
    ? numeric
    : raw;
}
