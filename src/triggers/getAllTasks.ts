import { Bundle, ZObject } from 'zapier-platform-core';

import { ApiResponse, nextDropdownPage, PAGE_SIZE, parseOk, readDropdownCursor, request } from '../client';
import { projectField, spaceField } from '../fields';

const perform = async (z: ZObject, bundle: Bundle) => {
  // The task list pages with a cursor. Zapier asks for the next page when the
  // user clicks "Load more". The cursor helpers in client.ts keep this
  // dropdown apart from the other dropdowns of the Zap.
  const projectId = String(bundle.inputData.project_id);
  const position = await readDropdownCursor(z, bundle, 'tasks', projectId);
  if (position == null) {
    return [];
  }

  const response = await request(z, bundle, {
    method: 'GET',
    path: `/projects/${projectId}/tasks`,
    params: position.after == null ? { limit: String(PAGE_SIZE) } : { limit: String(PAGE_SIZE), after: position.after },
  });

  const data: ApiResponse = parseOk(z, response.json);
  const items = (data.items ?? []).map((task) => ({
    id: task.id as string,
    title: (task.text ?? task.content ?? task.id) as string,
  }));
  // The live response has `hasMore` and `nextCursor`. A full page is the
  // fallback signal when they are missing.
  const hasMore = typeof data.hasMore === 'boolean' ? data.hasMore : items.length === PAGE_SIZE;
  const next = typeof data.nextCursor === 'string' && data.nextCursor !== '' ? data.nextCursor : undefined;
  return nextDropdownPage(z, bundle, 'tasks', projectId, position, items, { hasMore, next });
};

export default {
  operation: {
    perform,
    inputFields: [spaceField(false), projectField(true)],
    sample: { id: '099630d4-267e-4b22-894b-08b69f3a4d79', title: 'Buy milk' },
    outputFields: [
      { key: 'id', label: 'ID' },
      { key: 'title', label: 'Title' },
    ],
    canPaginate: true,
  },
  key: 'get_all_tasks',
  noun: 'Tasks',
  display: {
    label: 'Get All Tasks',
    description: 'List all tasks in a project.',
    hidden: true,
  },
};
