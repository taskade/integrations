import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TASKADE_API_V1_BASE = 'https://www.taskade.com/api/v1';

/**
 * Loads KEY=VALUE lines from `.env` in this folder when variables are not already set in
 * `process.env`. `node action.mjs` works on Node.js 20+, and `node --env-file=.env action.mjs`
 * works on Node.js 20.6+.
 */
export function loadDotEnv(envUrl = new URL('./.env', import.meta.url), env = process.env) {
  if (!existsSync(envUrl)) {
    return;
  }
  const lines = readFileSync(envUrl, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (env[key] === undefined) {
      env[key] = value;
    }
  }
}

/**
 * Creates a task at the end of a Taskade project with `POST /api/v1/projects/{projectId}/tasks`,
 * the same endpoint and payload shape that the Zapier Create Task action uses.
 */
export async function createTask({
  token,
  projectId,
  content,
  contentType = 'text/markdown',
  placement = 'beforeend',
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    throw new Error('Missing TASKADE_TOKEN');
  }
  if (!projectId) {
    throw new Error('Missing PROJECT_ID');
  }
  if (!content || !content.trim()) {
    throw new Error('Task content must not be empty');
  }

  const response = await fetchImpl(
    `${TASKADE_API_V1_BASE}/projects/${encodeURIComponent(projectId)}/tasks`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        tasks: [
          {
            contentType,
            content,
            placement,
          },
        ],
      }),
    },
  );

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    const message = data?.message ?? `Taskade API answered HTTP ${response.status}`;
    throw new Error(message);
  }

  const taskId = data.item?.[0]?.id ?? null;
  if (!taskId) {
    throw new Error('Missing task ID in Taskade API response');
  }

  return { taskId, projectId };
}

async function main() {
  loadDotEnv();
  const token = process.env.TASKADE_TOKEN?.trim();
  const projectId = process.env.PROJECT_ID?.trim();
  const content =
    process.argv.slice(2).join(' ').trim() ||
    process.env.TASK_CONTENT?.trim() ||
    'Hello from the Taskade API starter';

  const created = await createTask({ token, projectId, content });
  console.log(JSON.stringify(created, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
