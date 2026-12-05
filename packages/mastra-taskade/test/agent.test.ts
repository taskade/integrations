import { Agent } from '@mastra/core/agent';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { describe, expect, it } from 'vitest';

import { createTaskadeTools } from '../src/index.js';
import { API_KEY, mockFetch } from './helpers.js';

const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };

describe('a Mastra agent with the Taskade tools', () => {
  it('calls taskade-list-workspaces and answers from the result', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [{ id: 's1', name: 'Team A' }] } });

    // A scripted model: the first step calls the tool, the second step answers.
    const model = new MastraLanguageModelV2Mock({
      doGenerate: [
        {
          content: [{ type: 'tool-call', toolCallId: 'call-1', toolName: 'taskadeListWorkspaces', input: '{"limit":5}' }],
          finishReason: 'tool-calls',
          usage,
          warnings: [],
        },
        {
          content: [{ type: 'text', text: 'You have one workspace: Team A.' }],
          finishReason: 'stop',
          usage,
          warnings: [],
        },
      ],
    });

    const agent = new Agent({
      id: 'taskade-agent',
      name: 'Taskade agent',
      instructions: 'You help people work in Taskade.',
      model,
      tools: createTaskadeTools({ apiKey: API_KEY, fetch }),
    });

    const result = await agent.generate('Which Taskade workspaces do I have?');

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://www.taskade.com/api/v2/listSpaces');
    expect(result.toolResults.map(r => r.payload.result)).toEqual([
      { items: [{ id: 's1', name: 'Team A' }], total: 1, truncated: false },
    ]);
    expect(result.text).toBe('You have one workspace: Team A.');
  });
});
