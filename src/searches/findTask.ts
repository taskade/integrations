import { Bundle, ZObject } from 'zapier-platform-core';

import { ApiResponse, MAX_PAGES, parseOk, request, TASK_PAGE_SIZE } from '../client';
import { projectField, spaceField } from '../fields';

/**
 * Reads the task list page by page, 1,000 tasks for each request, and returns
 * the matches of the first page that has one. Thus a match in the first 1,000
 * tasks costs one request. The match runs here.
 */
const perform = async (z: ZObject, bundle: Bundle) => {
  const projectId = String(bundle.inputData.project_id);
  const query = String(bundle.inputData.query ?? '').toLowerCase();
  const seen = new Set<string>();
  let after: string | undefined;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await request(z, bundle, {
      method: 'GET',
      path: `/projects/${projectId}/tasks`,
      params: after == null ? { limit: String(TASK_PAGE_SIZE) } : { limit: String(TASK_PAGE_SIZE), after },
    });
    const data: ApiResponse = parseOk(z, response.json);
    const items = data.items ?? [];

    // A page that starts with a task that this search already read means that
    // the list changed during the search. Then the rest of the list is unknown.
    if (items.length > 0 && seen.has(String(items[0].id))) {
      throw new z.errors.Error(
        'The task list changed while Find Task read it. Run the step again.',
        'list_changed',
        409,
      );
    }
    items.forEach((task) => seen.add(String(task.id)));

    const matches = items
      .filter((task) =>
        String(task.text ?? task.content ?? '')
          .toLowerCase()
          .includes(query),
      )
      .map((task) => ({ id: task.id as string, text: (task.text ?? task.content ?? '') as string }));
    if (matches.length > 0) {
      return matches;
    }

    // The live response has `hasMore` and `nextCursor`. A full page is the
    // fallback signal when they are missing.
    const hasMore = typeof data.hasMore === 'boolean' ? data.hasMore : items.length === TASK_PAGE_SIZE;
    if (!hasMore || items.length === 0) {
      return [];
    }
    after =
      typeof data.nextCursor === 'string' && data.nextCursor !== ''
        ? data.nextCursor
        : String(items[items.length - 1].id);
  }

  throw new z.errors.Error(
    `Find Task read the first ${MAX_PAGES * TASK_PAGE_SIZE} tasks of the project and found no match. Find Task does not read past this limit.`,
    'invalid_input',
    400,
  );
};

export default {
  key: 'find_task',
  noun: 'Task',
  display: {
    label: 'Find Task',
    description: 'Finds a task in a Taskade project by text that it contains.',
    hidden: false,
  },
  operation: {
    inputFields: [
      spaceField(false),
      projectField(true),
      {
        key: 'query',
        label: 'Search Text',
        type: 'string',
        required: true,
        helpText: 'Returns tasks whose text contains this value.',
      },
    ],
    perform,
    sample: { id: '099630d4-267e-4b22-894b-08b69f3a4d79', text: 'Buy milk' },
    outputFields: [
      { key: 'id', label: 'Task ID' },
      { key: 'text', label: 'Text' },
    ],
  },
};
