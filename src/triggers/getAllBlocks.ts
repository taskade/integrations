import { Bundle, ZObject } from 'zapier-platform-core';

import { nextDropdownPage, PAGE_SIZE, readDropdownCursor } from '../client';

interface Block {
  id: string;
  text: string;
}

interface BlocksResponseOk {
  ok: true;
  items: Block[];
}

interface BlocksResponseError {
  ok: false;
  message: string;
}

type BlocksResponse = BlocksResponseOk | BlocksResponseError;

const perform = async (z: ZObject, bundle: Bundle) => {
  // The block list pages with a cursor, the same way as the task list. Zapier
  // asks for the next page when the user clicks "Load more". The cursor
  // helpers in client.ts keep this dropdown apart from the other dropdowns of
  // the Zap.
  const projectId = String(bundle.inputData.project_id);
  const position = await readDropdownCursor(z, bundle, 'blocks', projectId);
  if (position == null) {
    return [];
  }

  const response = await z.request({
    url: `https://www.taskade.com/api/v1/projects/${projectId}/blocks`,
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${bundle.authData.access_token}`,
    },
    params: position.after == null ? { limit: String(PAGE_SIZE) } : { limit: String(PAGE_SIZE), after: position.after },
  });

  const data: BlocksResponse = response.json;

  if (!data.ok) {
    throw new z.errors.Error(data.message, 'invalid_input', 400);
  }

  // The block list has no `hasMore` field, so a full page means "maybe more".
  const items = data.items.map((i) => ({ id: i.id, title: i.text }));
  return nextDropdownPage(z, bundle, 'blocks', projectId, position, items, { hasMore: items.length === PAGE_SIZE });
};

export default {
  operation: {
    perform: perform,
    inputFields: [
      {
        key: 'space_id',
        type: 'string',
        label: 'Space ID',
        dynamic: 'get_all_spaces.id.name',
        required: false,
        list: false,
        altersDynamicFields: false,
      },
      {
        key: 'project_id',
        type: 'string',
        label: 'Project ID',
        dynamic: 'get_all_projects.id.title',
        required: true,
        list: false,
        altersDynamicFields: true,
      },
    ],
    sample: { id: '861d426a-6366-41c6-8452-810b07995b6c', title: '🚩 Backlog' },
    outputFields: [
      { key: 'id', label: 'ID' },
      { key: 'title', label: 'Title' },
    ],
    canPaginate: true,
  },
  key: 'get_all_blocks',
  noun: 'Blocks',
  display: {
    label: 'Get All Blocks',
    description: 'List all blocks from a project.',
    hidden: true,
  },
};
