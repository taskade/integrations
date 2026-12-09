import type { PluginHttp, PluginHttpOptions } from '@super-productivity/plugin-api';
import { describe, expect, it } from 'vitest';
import { API_BASE_URL, createTaskadeProvider, projectLink } from '../src/provider';

const PROJECT = 'A1b2C3d4E5f6G7h8';
const TASKS = `${API_BASE_URL}/projects/${PROJECT}/tasks`;
const config = { token: 'token', projectId: PROJECT };

type Route = (options?: PluginHttpOptions) => unknown;

const httpError = (status: number) =>
  Object.assign(new Error(`Request failed with status ${status}`), { status });

/** A PluginHttp that answers GET requests from a route table and records each call. */
const fakeHttp = (routes: Record<string, Route>) => {
  const calls: { url: string; params?: Record<string, string> }[] = [];
  const get = async <T>(url: string, options?: PluginHttpOptions): Promise<T> => {
    calls.push({ url, params: options?.params });
    const route = routes[url];
    if (!route) {
      throw httpError(404);
    }
    return route(options) as T;
  };
  const unused = async (): Promise<never> => {
    throw new Error('not used');
  };
  const http: PluginHttp = {
    get,
    post: unused,
    put: unused,
    patch: unused,
    delete: unused,
    request: unused,
  };
  return { http, calls };
};

const ROOT = { id: 'root', text: 'Project title', completed: false };
const taskA = { id: 'a', text: 'Write the brief', parentId: 'root', completed: false };
const taskA1 = { id: 'a1', text: 'Find sources', parentId: 'a', completed: false };
const taskB = { id: 'b', text: 'Send the invoice', parentId: 'root', completed: true };
const taskC = { id: 'c', text: 'Book the room', parentId: 'root', completed: false };

const onePage = () => ({ ok: true, items: [ROOT, taskA, taskA1, taskB, taskC], hasMore: false, nextCursor: null });

const provider = createTaskadeProvider((key) => key);

describe('getHeaders', () => {
  it('sends the token as a Bearer token', () => {
    expect(provider.getHeaders({ token: ' tok ' })).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer tok',
    });
  });

  it('sends no Authorization header without a token', () => {
    expect(provider.getHeaders({})).toEqual({ Accept: 'application/json' });
  });
});

describe('getNewIssuesForBacklog', () => {
  it('returns the open tasks, without the project title', async () => {
    const { http, calls } = fakeHttp({ [TASKS]: onePage });
    const results = await provider.getNewIssuesForBacklog!(config, http);

    expect(calls).toEqual([{ url: TASKS, params: { limit: '1000' } }]);
    expect(results).toEqual([
      { id: 'a', title: 'Write the brief', url: projectLink(PROJECT), status: 'open', state: 'open', lastUpdated: 1 },
      {
        id: 'a1',
        title: 'Find sources',
        url: projectLink(PROJECT),
        status: 'open',
        state: 'open',
        lastUpdated: 1,
        parentId: 'a',
      },
      { id: 'c', title: 'Book the room', url: projectLink(PROJECT), status: 'open', state: 'open', lastUpdated: 1 },
    ]);
  });

  it('follows nextCursor while hasMore is true', async () => {
    const { http, calls } = fakeHttp({
      [TASKS]: (options) =>
        options?.params?.after === 'a1'
          ? { ok: true, items: [taskB, taskC], hasMore: false, nextCursor: null }
          : { ok: true, items: [ROOT, taskA, taskA1], hasMore: true, nextCursor: 'a1' },
    });
    const results = await provider.getNewIssuesForBacklog!(config, http);

    expect(calls.map((call) => call.params)).toEqual([{ limit: '1000' }, { limit: '1000', after: 'a1' }]);
    expect(results.map((result) => result.id)).toEqual(['a', 'a1', 'c']);
  });

  it('fails, and returns no partial list, after 50 pages with more tasks', async () => {
    const { http, calls } = fakeHttp({
      [TASKS]: () => ({ ok: true, items: [taskA], hasMore: true, nextCursor: 'next' }),
    });
    await expect(provider.getNewIssuesForBacklog!(config, http)).rejects.toThrow(
      'This Taskade project has more than 50000 tasks.',
    );
    expect(calls).toHaveLength(50);
  });

  it('fails when no project is selected', async () => {
    const { http, calls } = fakeHttp({});
    await expect(provider.getNewIssuesForBacklog!({ token: 'token' }, http)).rejects.toThrow(
      'Select a Taskade project',
    );
    expect(calls).toEqual([]);
  });
});

describe('searchIssues', () => {
  it('matches the text of open tasks, ignoring case', async () => {
    const { http } = fakeHttp({ [TASKS]: onePage });
    const results = await provider.searchIssues('  THE ', config, http);
    expect(results.map((result) => result.id)).toEqual(['a', 'c']);
  });

  it('returns every open task for an empty term', async () => {
    const { http } = fakeHttp({ [TASKS]: onePage });
    const results = await provider.searchIssues('', config, http);
    expect(results.map((result) => result.id)).toEqual(['a', 'a1', 'c']);
  });
});

describe('getById', () => {
  it('returns the task with its note', async () => {
    const { http, calls } = fakeHttp({
      [`${TASKS}/b`]: () => ({ ok: true, item: taskB }),
      [`${TASKS}/b/note`]: () => ({ ok: true, item: { type: 'text/markdown', value: 'Due **Friday**' } }),
    });
    const issue = await provider.getById('b', config, http);

    expect(calls.map((call) => call.url)).toEqual([`${TASKS}/b`, `${TASKS}/b/note`]);
    expect(issue).toEqual({
      id: 'b',
      title: 'Send the invoice',
      body: 'Due **Friday**',
      url: projectLink(PROJECT),
      state: 'done',
      lastUpdated: 2,
    });
  });

  it('returns an empty note when the note route answers 404', async () => {
    const { http } = fakeHttp({ [`${TASKS}/a`]: () => ({ ok: true, item: taskA }) });
    const issue = await provider.getById('a', config, http);
    expect(issue.body).toBe('');
    expect(issue.state).toBe('open');
    expect(issue.lastUpdated).toBe(1);
  });

  it('passes on a 404 for a task that does not exist', async () => {
    const { http } = fakeHttp({});
    await expect(provider.getById('gone', config, http)).rejects.toMatchObject({ status: 404 });
  });

  it('passes on an error of the note route other than 404', async () => {
    const { http } = fakeHttp({
      [`${TASKS}/a`]: () => ({ ok: true, item: taskA }),
      [`${TASKS}/a/note`]: () => {
        throw httpError(429);
      },
    });
    await expect(provider.getById('a', config, http)).rejects.toMatchObject({ status: 429 });
  });

  it('encodes the ids in the URL', async () => {
    const { http, calls } = fakeHttp({});
    await expect(provider.getById('a/b', { token: 'token', projectId: 'p q' }, http)).rejects.toThrow();
    expect(calls[0]?.url).toBe(`${API_BASE_URL}/projects/p%20q/tasks/a%2Fb`);
  });
});

describe('getByIds', () => {
  it('reads the asked tasks from one list request', async () => {
    const { http, calls } = fakeHttp({ [TASKS]: onePage });
    const issues = await provider.getByIds!(['b', 'c', 'gone'], config, http);

    expect(calls).toHaveLength(1);
    expect(issues).toEqual([
      { id: 'b', title: 'Send the invoice', body: '', url: projectLink(PROJECT), state: 'done', lastUpdated: 2 },
      { id: 'c', title: 'Book the room', body: '', url: projectLink(PROJECT), state: 'open', lastUpdated: 1 },
    ]);
  });
});

describe('testConnection', () => {
  it('is true when the project can be read', async () => {
    const { http, calls } = fakeHttp({
      [`${API_BASE_URL}/projects/${PROJECT}`]: () => ({ ok: true, item: { id: PROJECT } }),
    });
    expect(await provider.testConnection!(config, http)).toBe(true);
    expect(calls.map((call) => call.url)).toEqual([`${API_BASE_URL}/projects/${PROJECT}`]);
  });

  it('is false when the request fails', async () => {
    const { http } = fakeHttp({});
    expect(await provider.testConnection!(config, http)).toBe(false);
  });
});

describe('project select field', () => {
  it('lists the projects of the user', async () => {
    const { http, calls } = fakeHttp({
      [`${API_BASE_URL}/me/projects`]: () => ({
        ok: true,
        items: [{ id: 'p1', name: 'Launch plan' }, { id: 'p2' }],
      }),
    });
    const field = provider.configFields.find((f) => f.key === 'projectId');
    const options = await field?.loadOptions?.({ token: 'token' }, http);

    expect(calls).toEqual([{ url: `${API_BASE_URL}/me/projects`, params: { limit: '100', sort: 'viewed-desc' } }]);
    expect(options).toEqual([
      { label: 'Launch plan', value: 'p1' },
      { label: 'p2', value: 'p2' },
    ]);
  });
});

describe('getIssueLink and doneStates', () => {
  it('links to the project page', () => {
    expect(provider.getIssueLink('a', config)).toBe(`https://www.taskade.com/d/${PROJECT}`);
    expect(provider.getIssueLink('a', {})).toBe('');
  });

  it('marks a completed task as done', () => {
    expect(provider.doneStates).toEqual(['done']);
  });
});
