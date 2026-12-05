import { Bundle, ZObject } from 'zapier-platform-core';

import { ApiResponse, PAGE_SIZE, parseOk, request } from '../client';
import { spaceField } from '../fields';

/**
 * A polling trigger on the AI agents of one folder. The API lists them newest
 * first, so one page of the newest 100 agents holds every agent added since
 * the last poll, unless more than 100 were added in that time. Zapier keeps
 * the `id` of each agent that it has seen, and starts the Zap once for each
 * new `id`.
 */
const perform = async (z: ZObject, bundle: Bundle) => {
  const response = await request(z, bundle, {
    method: 'GET',
    path: `/folders/${bundle.inputData.space_id}/agents`,
    params: { limit: String(PAGE_SIZE), page: '1' },
  });
  const data: ApiResponse = parseOk(z, response.json);
  // The API schema allows a null row. Skip it.
  return (data.items ?? []).filter((agent) => agent != null).map((agent) => ({
    id: agent.id as string,
    name: (agent.name ?? '') as string,
    folderId: (agent.space_id ?? bundle.inputData.space_id) as string,
  }));
};

export default {
  key: 'new_agent',
  noun: 'Agent',
  display: {
    label: 'New AI Agent',
    description: 'Triggers when a new Taskade AI agent is added to a folder.',
    hidden: false,
  },
  operation: {
    type: 'polling',
    perform,
    inputFields: [
      {
        ...spaceField(true),
        label: 'Folder',
        helpText: 'The folder to watch for new AI agents.',
      },
    ],
    sample: { id: 'agent-123', name: 'Support Triage', folderId: '1UsRFaZu9XgyTFej' },
    outputFields: [
      { key: 'id', label: 'Agent ID' },
      { key: 'name', label: 'Agent Name' },
      { key: 'folderId', label: 'Folder ID' },
    ],
  },
};
