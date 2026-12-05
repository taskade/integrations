import { Bundle, ZObject } from 'zapier-platform-core';

import { MAX_PAGES } from '../client';
import FindProject from '../searches/findProject';
import FindTask from '../searches/findTask';
import GetAllAgents from '../triggers/getAllAgents';
import GetAllAssignableMembers from '../triggers/getAllAssignableMembers';
import GetAllProjects from '../triggers/getAllProjects';
import GetAllProjectTemplates from '../triggers/getAllProjectTemplates';
import GetAllTasks from '../triggers/getAllTasks';
import GetAllBlocks from '../triggers/getAllBlocks';

// A stand-in for the Taskade API. It pages a list of `total` rows with the
// `page` and `limit` query parameters, the same way that the public API does.
// `defaultLimit` is the page size that the API uses when no `limit` is sent.
// With `ignorePage`, it returns the first page for every request, which is the
// bad response that the page bound protects against.

interface FakeRequest {
  url: string;
  method: string;
  params?: Record<string, string | undefined>;
}

const pagedZ = (total: number, options: { defaultLimit?: number; ignorePage?: boolean } = {}) => {
  const rows = Array.from({ length: total }, (_, index) => ({
    id: `id-${index + 1}`,
    name: `Row ${index + 1}`,
    handle: `user${index + 1}`,
    displayName: `User ${index + 1}`,
  }));
  const calls: FakeRequest[] = [];
  const z = {
    request: async (request: FakeRequest) => {
      calls.push(request);
      const limit = Number(request.params?.limit ?? options.defaultLimit ?? 100);
      const page = options.ignorePage ? 1 : Number(request.params?.page ?? 1);
      const items = rows.slice((page - 1) * limit, page * limit);
      return { status: 200, json: { ok: true, items } };
    },
    errors: { Error: class extends Error {} },
  } as unknown as ZObject;
  return { z, calls };
};

const bundleFor = (inputData: Record<string, unknown>, page?: number) =>
  ({
    authData: { access_token: 'token' },
    inputData,
    meta: page === undefined ? {} : { page },
  }) as unknown as Bundle;

const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id);

describe('dropdown: get_all_projects without a folder', () => {
  it('shows the projects after the first 100 when Zapier asks for the next page', async () => {
    const { z } = pagedZ(150);
    const first = await GetAllProjects.operation.perform(z, bundleFor({}, 0));
    const second = await GetAllProjects.operation.perform(z, bundleFor({}, 1));
    expect(first).toHaveLength(100);
    expect(ids(second)).toEqual(Array.from({ length: 50 }, (_, index) => `id-${index + 101}`));
  });

  it('sends the page and limit parameters of GET /me/projects', async () => {
    const { z, calls } = pagedZ(150);
    await GetAllProjects.operation.perform(z, bundleFor({}, 1));
    expect(calls[0].url).toBe('https://www.taskade.com/api/v1/me/projects');
    expect(calls[0].params).toEqual({ limit: '100', page: '2' });
  });

  it('returns no rows after the last page', async () => {
    const { z } = pagedZ(150);
    expect(await GetAllProjects.operation.perform(z, bundleFor({}, 2))).toEqual([]);
  });

  it('stops at the page bound when the API ignores the page parameter', async () => {
    const { z, calls } = pagedZ(150, { ignorePage: true });
    expect(await GetAllProjects.operation.perform(z, bundleFor({}, MAX_PAGES))).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('dropdown: get_all_projects in a folder', () => {
  it('lists the folder projects on the first page', async () => {
    const { z, calls } = pagedZ(3);
    const result = await GetAllProjects.operation.perform(z, bundleFor({ space_id: 'folder-1' }, 0));
    expect(ids(result)).toEqual(['id-1', 'id-2', 'id-3']);
    expect(calls[0].url).toBe('https://www.taskade.com/api/v1/folders/folder-1/projects');
  });

  it('does not repeat the folder projects when Zapier asks for the next page', async () => {
    // GET /folders/{folderId}/projects takes no page parameter, so one request returns every row.
    const { z, calls } = pagedZ(3);
    expect(await GetAllProjects.operation.perform(z, bundleFor({ space_id: 'folder-1' }, 1))).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('search: find_project without a folder', () => {
  it('finds a project that is after the first 100', async () => {
    const { z } = pagedZ(150);
    const result = await FindProject.operation.perform(z, bundleFor({ query: 'Row 130' }));
    expect(result).toEqual([{ id: 'id-130', name: 'Row 130' }]);
  });

  it('reads at most the page bound when the API ignores the page parameter', async () => {
    const { z, calls } = pagedZ(150, { ignorePage: true });
    expect(await FindProject.operation.perform(z, bundleFor({ query: 'no match' }))).toEqual([]);
    expect(calls).toHaveLength(MAX_PAGES);
  });
});

describe('dropdowns on other page-numbered lists', () => {
  it('get_all_agents shows the second page', async () => {
    const { z, calls } = pagedZ(130, { defaultLimit: 20 });
    const result = await GetAllAgents.operation.perform(z, bundleFor({ space_id: 'folder-1' }, 1));
    expect(ids(result)).toEqual(Array.from({ length: 30 }, (_, index) => `id-${index + 101}`));
    expect(calls[0].params).toEqual({ limit: '100', page: '2' });
  });

  it('get_all_project_templates shows more than the 20 rows of the default page', async () => {
    const { z } = pagedZ(30, { defaultLimit: 20 });
    const result = await GetAllProjectTemplates.operation.perform(z, bundleFor({ space_id: 'folder-1' }, 0));
    expect(result).toHaveLength(30);
  });

  it('get_all_assignable_members shows more than the 20 rows of the default page', async () => {
    const { z, calls } = pagedZ(30, { defaultLimit: 20 });
    const result = await GetAllAssignableMembers.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    expect(result).toHaveLength(30);
    expect(calls[0].url).toBe('https://www.taskade.com/api/v1/projects/project-1/members');
  });

  it('every page-numbered dropdown tells Zapier that it can load more rows', () => {
    for (const trigger of [GetAllProjects, GetAllAgents, GetAllProjectTemplates, GetAllAssignableMembers]) {
      const { canPaginate } = trigger.operation as { canPaginate?: boolean };
      expect({ key: trigger.key, canPaginate }).toEqual({
        key: trigger.key,
        canPaginate: true,
      });
    }
  });

  it('every page-numbered dropdown stops at the page bound', async () => {
    const triggers = [
      { trigger: GetAllAgents, inputData: { space_id: 'folder-1' } },
      { trigger: GetAllProjectTemplates, inputData: { space_id: 'folder-1' } },
      { trigger: GetAllAssignableMembers, inputData: { project_id: 'project-1' } },
    ];
    for (const { trigger, inputData } of triggers) {
      const { z, calls } = pagedZ(150, { ignorePage: true });
      expect(await trigger.operation.perform(z, bundleFor(inputData, MAX_PAGES))).toEqual([]);
      expect(calls).toHaveLength(0);
    }
  });
});

// A stand-in for the task and block lists of the Taskade API. They page with
// a cursor: `after` is the ID of the last row of the page before. When an
// `after` ID is not in the list, this fake starts again at the first row, the
// worst case for the app.
// The task list also answers `hasMore` and `nextCursor`, as the live v1
// response does. The block list has no such fields. The fake `z` keeps the
// one cursor that Zapier stores for each Zap.
const cursorZ = (
  total: number,
  options: { ignoreAfter?: boolean; deleteAfterFirstRequest?: string; idPrefix?: string } = {},
) => {
  const lists: Record<string, Array<{ id: string; text: string; completed: boolean }>> = {
    tasks: Array.from({ length: total }, (_, index) => ({
      id: `${options.idPrefix ?? 'task-'}${index + 1}`,
      text: `Task ${index + 1}`,
      completed: false,
    })),
    blocks: Array.from({ length: total }, (_, index) => ({
      id: `block-${index + 1}`,
      text: `Block ${index + 1}`,
      completed: false,
    })),
  };
  const remove = (list: 'tasks' | 'blocks', id: string) => {
    lists[list] = lists[list].filter((row) => row.id !== id);
  };
  const calls: FakeRequest[] = [];
  const store = { cursor: '' };
  const z = {
    request: async (request: FakeRequest) => {
      calls.push(request);
      const list = request.url.endsWith('/blocks') ? 'blocks' : 'tasks';
      const rows = lists[list];
      const limit = Number(request.params?.limit ?? 100);
      const after = options.ignoreAfter ? undefined : request.params?.after;
      const start = after == null ? 0 : rows.findIndex((row) => row.id === after) + 1;
      const items = rows.slice(start, start + limit);
      if (options.deleteAfterFirstRequest != null) {
        remove(list, options.deleteAfterFirstRequest);
      }
      if (list === 'blocks') {
        return { status: 200, json: { ok: true, items } };
      }
      const hasMore = start + limit < rows.length;
      const nextCursor = hasMore ? items[items.length - 1].id : null;
      return { status: 200, json: { ok: true, items, hasMore, nextCursor } };
    },
    cursor: {
      get: async () => store.cursor,
      set: async (value: string) => {
        store.cursor = value;
        return null;
      },
    },
    errors: { Error: class extends Error {} },
  } as unknown as ZObject;
  return { z, calls, store, remove };
};

describe('dropdowns on cursor lists (#50)', () => {
  it('get_all_tasks shows all 250 tasks over three loads', async () => {
    const { z, calls } = cursorZ(250);
    const loads = [];
    for (let page = 0; page < 4; page++) {
      loads.push(await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, page)));
    }
    expect(loads.map((rows) => rows.length)).toEqual([100, 100, 50, 0]);
    expect(ids(loads.flat())).toEqual(Array.from({ length: 250 }, (_, index) => `task-${index + 1}`));
    expect(calls[0].url).toBe('https://www.taskade.com/api/v1/projects/project-1/tasks');
    expect(calls[0].params).toEqual({ limit: '100' });
    expect(calls[1].params).toEqual({ limit: '100', after: 'task-100' });
    // The fourth load sends no request: the third page was the last one.
    expect(calls).toHaveLength(3);
  });

  it('get_all_blocks shows the blocks after the first 100', async () => {
    const { z, calls } = cursorZ(150);
    const first = await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    const second = await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1));
    expect(first).toHaveLength(100);
    expect(ids(second)).toEqual(Array.from({ length: 50 }, (_, index) => `block-${index + 101}`));
    expect(calls[1].url).toBe('https://www.taskade.com/api/v1/projects/project-1/blocks');
    expect(calls[1].params).toEqual({ limit: '100', after: 'block-100' });
  });

  it('stores the cursor with the list name, the project ID and the page', async () => {
    const { z, store } = cursorZ(250);
    await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    expect(store.cursor).toBe('tasks:project-1:0:task-1:task-100');
    await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    expect(store.cursor).toBe('blocks:project-1:0:block-1:block-100');
  });

  it('keeps two task dropdowns on the same project apart', async () => {
    // Move Task has two task fields on one project, and Zapier keeps one cursor for each Zap.
    const { z } = cursorZ(400);
    const fieldA0 = await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    const fieldA1 = await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1));
    await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0)); // field B
    const fieldA2 = await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 2));
    expect(ids(fieldA0)[0]).toBe('task-1');
    expect(ids(fieldA1)[0]).toBe('task-101');
    // Field A never shows the rows of page 0 or page 1 again.
    expect(fieldA2).toEqual([]);
  });

  it('keeps two block dropdowns on the same project apart', async () => {
    const { z } = cursorZ(400);
    await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1));
    await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    expect(await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 2))).toEqual([]);
  });

  it('reads a cursor whose IDs contain a colon', async () => {
    const { z, calls } = cursorZ(250, { idPrefix: 'a:b:' });
    await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    const second = await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1));
    expect(ids(second)[0]).toBe('a:b:101');
    expect(calls[1].params).toEqual({ limit: '100', after: 'a:b:100' });
  });

  it('offers no next page when a project has exactly 100 tasks and hasMore is false', async () => {
    const { z, calls, store } = cursorZ(100);
    expect(await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0))).toHaveLength(100);
    expect(store.cursor).toBe('');
    expect(await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1))).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it('ignores the cursor of another dropdown in the same Zap', async () => {
    const { z, calls } = cursorZ(250);
    await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    // The user opens the Block dropdown, which stores its own cursor.
    await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    // Then "Load more" on the Task dropdown must not read the block cursor.
    expect(await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1))).toEqual([]);
    // The same for the cursor of a task dropdown on another project.
    await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-2' }, 0));
    expect(await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1))).toEqual([]);
    expect(calls).toHaveLength(3);
  });

  it('shows no task again when the cursor task is deleted between two loads', async () => {
    const { z, store, remove } = cursorZ(250);
    await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    remove('tasks', 'task-100');
    // This fake does not find `after`, so it answers the first page again.
    expect(await GetAllTasks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1))).toEqual([]);
    expect(store.cursor).toBe('');
  });

  it('shows no block again when the cursor block is deleted between two loads', async () => {
    const { z, remove } = cursorZ(250);
    await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
    remove('blocks', 'block-100');
    expect(await GetAllBlocks.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1))).toEqual([]);
  });

  it('clears the cursor after the last page', async () => {
    for (const trigger of [GetAllTasks, GetAllBlocks]) {
      const { z, store } = cursorZ(150);
      await trigger.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
      expect(store.cursor).not.toBe('');
      await trigger.operation.perform(z, bundleFor({ project_id: 'project-1' }, 1));
      expect(store.cursor).toBe('');
    }
  });

  it('both cursor dropdowns tell Zapier that they can load more rows', () => {
    for (const trigger of [GetAllTasks, GetAllBlocks]) {
      const { canPaginate } = trigger.operation as { canPaginate?: boolean };
      expect({ key: trigger.key, canPaginate }).toEqual({ key: trigger.key, canPaginate: true });
    }
  });

  it('both cursor dropdowns stop at the page bound', async () => {
    for (const trigger of [GetAllTasks, GetAllBlocks]) {
      const { z, calls } = cursorZ(250);
      await trigger.operation.perform(z, bundleFor({ project_id: 'project-1' }, 0));
      expect(await trigger.operation.perform(z, bundleFor({ project_id: 'project-1' }, MAX_PAGES))).toEqual([]);
      expect(calls).toHaveLength(1);
    }
  });
});

describe('search: find_task (#50)', () => {
  it('finds task 201 with one request', async () => {
    const { z, calls } = cursorZ(250);
    const result = await FindTask.operation.perform(z, bundleFor({ project_id: 'project-1', query: 'task 201' }));
    expect(result).toEqual([{ id: 'task-201', text: 'Task 201' }]);
    expect(calls).toHaveLength(1);
  });

  it('returns at the first page that has a match', async () => {
    const { z, calls } = cursorZ(1500);
    const result = await FindTask.operation.perform(z, bundleFor({ project_id: 'project-1', query: 'Task 999' }));
    expect(ids(result)).toEqual(['task-999']);
    expect(calls).toHaveLength(1);
  });

  it('reads the next page with nextCursor when the first page has no match', async () => {
    const { z, calls } = cursorZ(1500);
    const result = await FindTask.operation.perform(z, bundleFor({ project_id: 'project-1', query: 'Task 1201' }));
    expect(result).toEqual([{ id: 'task-1201', text: 'Task 1201' }]);
    expect(calls.map((call) => call.params)).toEqual([
      { limit: '1000' },
      { limit: '1000', after: 'task-1000' },
    ]);
  });

  it('stops when hasMore is false, also after a full page', async () => {
    const { z, calls } = cursorZ(1000);
    expect(await FindTask.operation.perform(z, bundleFor({ project_id: 'project-1', query: 'no match' }))).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it('fails with a clear message at the page bound, not with an empty result', async () => {
    const { z, calls } = cursorZ(MAX_PAGES * 1000 + 1);
    await expect(
      FindTask.operation.perform(z, bundleFor({ project_id: 'project-1', query: 'no match' })),
    ).rejects.toThrow('Find Task read the first 20000 tasks of the project and found no match.');
    expect(calls).toHaveLength(MAX_PAGES);
  });

  it('fails with a clear message when the list starts again after a deleted task', async () => {
    const { z, calls } = cursorZ(1500, { deleteAfterFirstRequest: 'task-1000' });
    await expect(
      FindTask.operation.perform(z, bundleFor({ project_id: 'project-1', query: 'no match' })),
    ).rejects.toThrow('The task list changed while Find Task read it.');
    expect(calls).toHaveLength(2);
  });
});
