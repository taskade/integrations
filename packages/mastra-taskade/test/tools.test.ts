import { describe, expect, it } from 'vitest';

import { createTaskadeTools } from '../src/index.js';
import { API_KEY, mockFetch } from './helpers.js';

type Tools = ReturnType<typeof createTaskadeTools>;

// Calls a tool the way an agent does: input validation and schema defaults run first.
async function run<K extends keyof Tools>(tools: Tools, name: K, input: Record<string, unknown>) {
  const tool = tools[name] as unknown as { execute: (input: unknown, context: unknown) => Promise<unknown> };
  return tool.execute(input, {});
}

describe('createTaskadeTools', () => {
  it('returns nine tools with ids, descriptions and schemas, and needs no key to create them', () => {
    const tools = createTaskadeTools({ apiKey: '' });

    expect(Object.keys(tools)).toEqual([
      'taskadeListWorkspaces',
      'taskadeListProjects',
      'taskadeGetProjectMarkdown',
      'taskadeListTasks',
      'taskadeCreateTask',
      'taskadeCompleteTask',
      'taskadeCreateProject',
      'taskadeListAgents',
      'taskadePromptAgent',
    ]);
    for (const tool of Object.values(tools)) {
      expect(tool.id).toMatch(/^taskade-/);
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema).toBeDefined();
      expect(tool.outputSchema).toBeDefined();
      // The model knows each tool by its record key, so the text names tools by key, not by id.
      const inputJsonSchema = tool.inputSchema?.['~standard'].jsonSchema.input({ target: 'draft-07' });
      const text = tool.description + JSON.stringify(inputJsonSchema);
      expect(text).not.toMatch(/taskade-/);
    }
  });
});

describe('taskade-list-workspaces', () => {
  it('sends the name filter and cuts the list to the limit', async () => {
    const { fetch, calls } = mockFetch({
      body: {
        ok: true,
        items: [
          { id: 's1', name: 'Team A' },
          { id: 's2', name: 'Team B' },
          { id: 's3', name: 'Team C' },
        ],
      },
    });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListWorkspaces', {
      nameContains: 'Team',
      limit: 2,
    });

    expect(calls[0]?.url).toMatch(/\/listSpaces$/);
    expect(calls[0]?.body).toEqual({ filterBy: { name: { operator: 'contains', value: 'Team' } } });
    expect(result).toEqual({
      items: [
        { id: 's1', name: 'Team A' },
        { id: 's2', name: 'Team B' },
      ],
      total: 3,
      truncated: true,
    });
  });

  it('sends an empty body without a filter', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [] } });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListWorkspaces', {});

    expect(calls[0]?.body).toEqual({});
    expect(result).toEqual({ items: [], total: 0, truncated: false });
  });
});

describe('taskade-list-projects', () => {
  it('sends spaceId and completed, and keeps only id, name and completed', async () => {
    const { fetch, calls } = mockFetch({
      body: {
        ok: true,
        items: [{ id: 'p1', name: 'Roadmap', completed: false, archived: false, color: null, icon: null, tags: [] }],
      },
    });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListProjects', {
      spaceId: 's1',
      completed: false,
    });

    expect(calls[0]?.url).toMatch(/\/listProjects$/);
    expect(calls[0]?.body).toEqual({ spaceId: 's1', completed: false });
    expect(result).toEqual({ items: [{ id: 'p1', name: 'Roadmap', completed: false }], total: 1, truncated: false });
  });
});

describe('taskade-get-project-markdown', () => {
  it('returns the Markdown and cuts it to maxCharacters', async () => {
    const content = `# Roadmap\n\n${'- [ ] task\n'.repeat(200)}`;
    const { fetch, calls } = mockFetch({
      body: { ok: true, item: { id: 'p1', name: 'Roadmap', contentType: 'text/markdown', content } },
    });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeGetProjectMarkdown', {
      projectId: 'p1',
      maxCharacters: 1000,
    });

    expect(calls[0]?.url).toMatch(/\/exportProject$/);
    expect(calls[0]?.body).toEqual({ projectId: 'p1' });
    expect(result).toEqual({
      id: 'p1',
      name: 'Roadmap',
      markdown: content.slice(0, 1000),
      totalCharacters: content.length,
      truncated: true,
    });
  });
});

describe('taskade-list-tasks', () => {
  const tasks = [
    { id: 't1', text: 'One', completed: false },
    { id: 't2', text: 'Two', parentId: 't1', completed: true },
    { id: 't3', text: 'Three', completed: false },
  ];

  it('asks for one more task than the limit, and returns a cursor when more follow', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: tasks } });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListTasks', {
      projectId: 'p1',
      limit: 2,
      completed: false,
      after: 't0',
    });

    expect(calls[0]?.url).toMatch(/\/listTasks$/);
    expect(calls[0]?.body).toEqual({ projectId: 'p1', limit: 3, completed: false, after: 't0' });
    expect(result).toEqual({
      items: [
        { id: 't1', text: 'One', completed: false },
        { id: 't2', text: 'Two', parentId: 't1', completed: true },
      ],
      hasMore: true,
      nextCursor: 't2',
    });
  });

  it('uses a default limit of 50 and returns no cursor on the last page', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: tasks } });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListTasks', { projectId: 'p1' });

    expect(calls[0]?.body).toEqual({ projectId: 'p1', limit: 51 });
    expect(result).toMatchObject({ hasMore: false });
    expect((result as { nextCursor?: string }).nextCursor).toBeUndefined();
  });

  it('refuses a limit above 100 before any request', async () => {
    const { fetch } = mockFetch();

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListTasks', {
      projectId: 'p1',
      limit: 500,
    });

    expect(result).toMatchObject({ error: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('taskade-create-task', () => {
  it('adds a task at the end of the project', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [{ id: 't9', text: 'Call Ana', completed: false }] } });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeCreateTask', {
      projectId: 'p1',
      content: 'Call Ana',
    });

    expect(calls[0]?.url).toMatch(/\/createTask$/);
    expect(calls[0]?.body).toEqual({
      projectId: 'p1',
      tasks: [{ contentType: 'text/markdown', content: 'Call Ana', placement: 'beforeend' }],
    });
    expect(result).toEqual({ id: 't9', text: 'Call Ana', completed: false });
  });

  it('adds a subtask under parentTaskId', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [{ id: 't10' }] } });

    await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeCreateTask', {
      projectId: 'p1',
      content: 'Step one',
      parentTaskId: 't9',
    });

    expect(calls[0]?.body).toEqual({
      projectId: 'p1',
      tasks: [{ contentType: 'text/markdown', content: 'Step one', placement: 'beforeend', taskId: 't9' }],
    });
  });
});

describe('taskade-complete-task', () => {
  it('sends projectId and taskId and returns recurred', async () => {
    const { fetch, calls } = mockFetch({
      body: { ok: true, item: { id: 't9', text: 'Call Ana', completed: true, recurred: false } },
    });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeCompleteTask', {
      projectId: 'p1',
      taskId: 't9',
    });

    expect(calls[0]?.url).toMatch(/\/completeTask$/);
    expect(calls[0]?.body).toEqual({ projectId: 'p1', taskId: 't9' });
    expect(result).toEqual({ id: 't9', completed: true, recurred: false });
  });
});

describe('taskade-create-project', () => {
  it('sends the Markdown with its content type and the view', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, item: { id: 'p2', name: 'Launch' } } });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeCreateProject', {
      spaceId: 's1',
      markdown: '# Launch\n\n- Draft\n- Review',
      view: 'board',
    });

    expect(calls[0]?.url).toMatch(/\/createProject$/);
    expect(calls[0]?.body).toEqual({
      spaceId: 's1',
      contentType: 'text/markdown',
      content: '# Launch\n\n- Draft\n- Review',
      view: 'board',
    });
    expect(result).toEqual({ id: 'p2', name: 'Launch' });
  });
});

describe('taskade-list-agents', () => {
  it('sends spaceId and the name filter, and leaves out the tools map', async () => {
    const { fetch, calls } = mockFetch({
      body: { ok: true, items: [{ id: 'a1', name: 'Helper', description: 'Answers questions', tools: { x: 'y' } }] },
    });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadeListAgents', {
      spaceId: 's1',
      nameContains: 'Help',
    });

    expect(calls[0]?.url).toMatch(/\/listAgents$/);
    expect(calls[0]?.body).toEqual({ spaceId: 's1', filterBy: { name: { operator: 'contains', value: 'Help' } } });
    expect(result).toEqual({
      items: [{ id: 'a1', name: 'Helper', description: 'Answers questions' }],
      total: 1,
      truncated: false,
    });
  });
});

describe('taskade-prompt-agent', () => {
  it('sends the prompt and returns the reply', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, summary: 'Two tickets are open.' } });

    const result = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadePromptAgent', {
      spaceId: 's1',
      agentId: 'a1',
      prompt: 'How many tickets are open?',
    });

    expect(calls[0]?.url).toMatch(/\/promptAgent$/);
    expect(calls[0]?.body).toEqual({ spaceId: 's1', agentId: 'a1', prompt: 'How many tickets are open?' });
    expect(result).toEqual({ reply: 'Two tickets are open.', totalCharacters: 21, truncated: false });
  });

  it('passes the API error to the agent without the key', async () => {
    const { fetch } = mockFetch({
      status: 403,
      body: { ok: false, code: 'FORBIDDEN', message: 'You do not have access to this agent' },
    });

    const error = await run(createTaskadeTools({ apiKey: API_KEY, fetch }), 'taskadePromptAgent', {
      spaceId: 's1',
      agentId: 'a1',
      prompt: 'Hello',
    }).catch((e: unknown) => e);

    expect(String((error as Error).message)).toContain('FORBIDDEN: You do not have access to this agent');
    expect(String((error as Error).message)).not.toContain(API_KEY);
  });
});
