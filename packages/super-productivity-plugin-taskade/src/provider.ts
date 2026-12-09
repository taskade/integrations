import type {
  IssueProviderPluginDefinition,
  PluginHttp,
  PluginIssue,
  PluginSearchResult,
} from '@super-productivity/plugin-api';

export const API_BASE_URL = 'https://www.taskade.com/api/v1';

// GET /projects/{projectId}/tasks returns at most 1000 tasks in each page.
const PAGE_SIZE = 1000;
const MAX_PAGES = 50;
const MAX_SEARCH_RESULTS = 50;

const STATE_OPEN = 'open';
const STATE_DONE = 'done';

interface TaskadeConfig {
  token?: string;
  projectId?: string;
}

interface TaskadeTask {
  id: string;
  text?: string;
  parentId?: string;
  completed?: boolean;
}

interface TaskPage {
  items?: TaskadeTask[];
  hasMore?: boolean;
  nextCursor?: string | null;
}

interface TaskResponse {
  item?: TaskadeTask | null;
}

interface NoteResponse {
  item?: { type?: string; value?: string } | null;
}

interface ProjectsResponse {
  items?: { id: string; name?: string }[];
}

type Translate = (key: string) => string;

const asConfig = (config: Record<string, unknown>): TaskadeConfig => config as TaskadeConfig;

const getProjectId = (config: Record<string, unknown>): string => {
  const projectId = (asConfig(config).projectId ?? '').trim();
  if (!projectId) {
    throw new Error('Select a Taskade project in the settings of this integration.');
  }
  return projectId;
};

const tasksUrl = (projectId: string): string =>
  `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/tasks`;

/** The page of a project in the Taskade web app. */
export const projectLink = (projectId: string): string =>
  `https://www.taskade.com/d/${encodeURIComponent(projectId)}`;

/**
 * The v1 API returns no change time for a task. The marker is 1 for an open task
 * and 2 for a completed task. A refresh pulls a task when its marker is greater
 * than the stored one, so a task that is completed in Taskade is pulled once.
 */
const updateMarker = (task: TaskadeTask): number => (task.completed ? 2 : 1);

const taskState = (task: TaskadeTask): string => (task.completed ? STATE_DONE : STATE_OPEN);

/**
 * All the tasks of a project, in the order of the project. The first item of the
 * list is the project title, the only item with no parentId. It is returned as
 * `rootId` and is not in `tasks`.
 */
const listTasks = async (
  projectId: string,
  http: PluginHttp,
): Promise<{ rootId: string | undefined; tasks: TaskadeTask[] }> => {
  const items: TaskadeTask[] = [];
  let after: string | null | undefined;
  let more = true;
  for (let page = 0; page < MAX_PAGES && more; page += 1) {
    const params: Record<string, string> = { limit: String(PAGE_SIZE) };
    if (after) {
      params.after = after;
    }
    const response = await http.get<TaskPage>(tasksUrl(projectId), { params });
    items.push(...(response.items ?? []));
    after = response.nextCursor;
    more = Boolean(response.hasMore && after);
  }
  // A partial list hides tasks from search, import and refresh. Fail instead.
  if (more) {
    throw new Error('This Taskade project has more than 50000 tasks.');
  }
  const rootId = items.find((task) => !task.parentId)?.id;
  return { rootId, tasks: items.filter((task) => task.parentId) };
};

const toSearchResult = (
  task: TaskadeTask,
  projectId: string,
  rootId: string | undefined,
): PluginSearchResult => ({
  id: task.id,
  title: task.text ?? '',
  url: projectLink(projectId),
  status: taskState(task),
  state: taskState(task),
  lastUpdated: updateMarker(task),
  // A subtask in Taskade becomes a subtask in Super Productivity when its parent is linked.
  ...(task.parentId && task.parentId !== rootId ? { parentId: task.parentId } : {}),
});

const toIssue = (task: TaskadeTask, projectId: string, note?: string): PluginIssue => ({
  id: task.id,
  title: task.text ?? '',
  body: note ?? '',
  url: projectLink(projectId),
  state: taskState(task),
  lastUpdated: updateMarker(task),
});

const errorStatus = (error: unknown): unknown =>
  typeof error === 'object' && error !== null && 'status' in error
    ? (error as { status: unknown }).status
    : undefined;

// The note route answers 404 when the task has no note.
const readNote = async (url: string, http: PluginHttp): Promise<string | undefined> => {
  try {
    return (await http.get<NoteResponse>(url)).item?.value;
  } catch (error) {
    if (errorStatus(error) === 404) {
      return undefined;
    }
    throw error;
  }
};

const openTasks = async (
  config: Record<string, unknown>,
  http: PluginHttp,
): Promise<PluginSearchResult[]> => {
  const projectId = getProjectId(config);
  const { rootId, tasks } = await listTasks(projectId, http);
  return tasks
    .filter((task) => !task.completed)
    .map((task) => toSearchResult(task, projectId, rootId));
};

export const createTaskadeProvider = (t: Translate): IssueProviderPluginDefinition => ({
  configFields: [
    {
      key: 'token',
      type: 'password',
      label: t('CFG.TOKEN'),
      description: t('CFG.TOKEN_DESC'),
      required: true,
    },
    {
      key: 'tokenHelp',
      type: 'link',
      label: t('CFG.HOW_TO_GET_TOKEN'),
      url: 'https://www.taskade.com/settings/api',
    },
    {
      key: 'projectId',
      type: 'select',
      label: t('CFG.PROJECT'),
      description: t('CFG.PROJECT_DESC'),
      required: true,
      async loadOptions(_config, http) {
        // Your projects, the most recently viewed first.
        const response = await http.get<ProjectsResponse>(`${API_BASE_URL}/me/projects`, {
          params: { limit: '100', sort: 'viewed-desc' },
        });
        return (response.items ?? []).map((project) => ({
          label: project.name || project.id,
          value: project.id,
        }));
      },
    },
  ],

  getHeaders(config): Record<string, string> {
    const token = (asConfig(config).token ?? '').trim();
    return token
      ? { Accept: 'application/json', Authorization: `Bearer ${token}` }
      : { Accept: 'application/json' };
  },

  async searchIssues(searchTerm, config, http) {
    const term = searchTerm.trim().toLowerCase();
    const results = await openTasks(config, http);
    return results
      .filter((result) => result.title.toLowerCase().includes(term))
      .slice(0, MAX_SEARCH_RESULTS);
  },

  async getById(issueId, config, http) {
    const projectId = getProjectId(config);
    const taskUrl = `${tasksUrl(projectId)}/${encodeURIComponent(issueId)}`;
    const response = await http.get<TaskResponse>(taskUrl);
    if (!response.item) {
      throw Object.assign(new Error('Taskade task not found'), { status: 404 });
    }
    return toIssue(response.item, projectId, await readNote(`${taskUrl}/note`, http));
  },

  async getByIds(issueIds, config, http) {
    const projectId = getProjectId(config);
    const wanted = new Set(issueIds);
    const { tasks } = await listTasks(projectId, http);
    return tasks.filter((task) => wanted.has(task.id)).map((task) => toIssue(task, projectId));
  },

  getIssueLink(_issueId, config) {
    const projectId = (asConfig(config).projectId ?? '').trim();
    return projectId ? projectLink(projectId) : '';
  },

  async testConnection(config, http) {
    try {
      await http.get(`${API_BASE_URL}/projects/${encodeURIComponent(getProjectId(config))}`);
      return true;
    } catch {
      return false;
    }
  },

  getNewIssuesForBacklog: openTasks,

  issueDisplay: [
    { field: 'title', label: t('DISPLAY.TASK'), type: 'link', linkField: 'url' },
    { field: 'state', label: t('DISPLAY.STATE'), type: 'text' },
    { field: 'body', label: t('DISPLAY.NOTE'), type: 'markdown', hideEmpty: true },
  ],

  doneStates: [STATE_DONE],
});
