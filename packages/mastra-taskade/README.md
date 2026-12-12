# @taskade/mastra

`@taskade/mastra` adds Taskade tools to [Mastra](https://mastra.ai) agents. Taskade is an AI-native workspace where Taskade Genesis turns one prompt into a live, hosted app with AI agents and automations.

The tools call the [Taskade Action API v2](https://www.taskade.com/docs) with a personal access token. A Mastra agent can then read and write the workspaces, projects, tasks and AI agents of your Taskade account.

The tools work with a personal access token on every Taskade plan. `taskadePromptAgent` uses AI credits, and the Free plan has no monthly AI credits. Refer to [Taskade pricing](https://www.taskade.com/pricing).

## Install

The package is not on npm yet. The first release on npm follows the merge of this package. After that release, this command installs it:

```bash
npm install @taskade/mastra @mastra/core zod
```

Until then, build the package from a clone of this repository:

```bash
git clone https://github.com/taskade/integrations.git
cd integrations/packages/mastra-taskade
npm ci --ignore-scripts
npm run build
npm pack
```

`npm pack` writes `taskade-mastra-0.1.0.tgz`. In your project, run `npm install <path to the .tgz file> @mastra/core zod`.

The package needs Node.js 22.13 or later, `@mastra/core` 1.79 or a later 1.x, and `zod` 3.25.1 or later, or `zod` 4.

## Set the API key

1. Create a personal access token in Taskade under [Settings > API](https://www.taskade.com/settings/api). The token starts with `tskdp_`.
2. Put it in the `TASKADE_API_KEY` environment variable, for example in your `.env` file:

   ```bash
   TASKADE_API_KEY=tskdp_your_token_here
   ```

You can also pass the key in code: `createTaskadeTools({ apiKey })`. The tools read the key on the first call, not when you create them. They remove spaces and line breaks around the key, and refuse a key with a control character inside.

## Add the tools to an agent

```typescript
import { Agent } from '@mastra/core/agent';
import { createTaskadeTools } from '@taskade/mastra';

export const taskadeAgent = new Agent({
  id: 'taskade-agent',
  name: 'Taskade agent',
  instructions:
    'You help the user plan work in Taskade. Call taskadeListWorkspaces first to get a workspace ID.',
  model: 'provider/model-name', // a model ID that Mastra supports
  tools: createTaskadeTools(),
});
```

To give the agent only some tools, pick them by key:

```typescript
const { taskadeListProjects, taskadeGetProjectMarkdown } = createTaskadeTools();
```

## Tools

The model knows each tool by its key, for example `taskadeListWorkspaces`. The tool ID is the `id` field of the tool object.

| Key | Tool ID | What it does | API operation |
|---|---|---|---|
| `taskadeListWorkspaces` | `taskade-list-workspaces` | Lists the workspaces that the key can reach, with an optional name filter | `listSpaces` |
| `taskadeListProjects` | `taskade-list-projects` | Lists the projects of a workspace. Archived projects are left out | `listProjects` |
| `taskadeGetProjectMarkdown` | `taskade-get-project-markdown` | Reads a whole project as Markdown | `exportProject` |
| `taskadeListTasks` | `taskade-list-tasks` | Lists the tasks of a project, one page at a time | `listTasks` |
| `taskadeCreateTask` | `taskade-create-task` | Adds a task at the end of a project, or as the last subtask of a task | `createTask` |
| `taskadeCompleteTask` | `taskade-complete-task` | Marks a task as complete. A task that repeats moves its date forward instead | `completeTask` |
| `taskadeCreateProject` | `taskade-create-project` | Creates a project from Markdown, with an optional view | `createProject` |
| `taskadeListAgents` | `taskade-list-agents` | Lists the AI agents of a workspace | `listAgents` |
| `taskadePromptAgent` | `taskade-prompt-agent` | Sends a prompt to a Taskade AI agent and returns its reply | `promptAgent` |

A prompt to a Taskade AI agent uses AI credits of the Taskade account.

### Limits on each read

Each read returns a bounded amount of data and tells the agent when it cut the result:

- The list tools take a `limit` (default 50). The reply has `total` and `truncated`.
- `taskadeListTasks` takes a `limit` of 1 to 100. When more tasks follow, the reply has `hasMore: true` and a `nextCursor` to pass as `after`.
- `taskadeGetProjectMarkdown` and `taskadePromptAgent` take `maxCharacters` (default 20000, at most 100000). The reply has `totalCharacters` and `truncated`.

### Errors

When the API refuses a call, the tool throws a `TaskadeApiError` with the operation, the HTTP status, the API error code and the API message, for example `Taskade API exportProject failed with HTTP 404 NOT_FOUND: Document not found`. The agent reads the message and can try again.

When no reply comes, for example after a network failure or a timeout, the tool throws an error with only the operation and the error class name, for example `Taskade API listSpaces request failed (TimeoutError). No reply came within 120000 ms.` The original error can hold the request headers, so the tool does not pass on its message or its cause. No error from the tools contains the API key.

The API allows 40 requests per 60 seconds for each IP address. Over the limit, the error has the `Retry-After` seconds from the API.

## Options

```typescript
createTaskadeTools({
  apiKey: 'tskdp_...', // default: process.env.TASKADE_API_KEY
  baseUrl: 'https://www.taskade.com/api/v2', // default
  timeoutMs: 120_000, // time limit for one request, default 120000
  fetch: customFetch, // default: globalThis.fetch
});
```

`createTaskadeClient(options)` returns the client that the tools use. `client.call(operation, body)` sends a JSON `POST` to `<baseUrl>/<operation>`. Use it for the other `POST` operations of the [Action API v2](https://www.taskade.com/api/documentation/v2/json) that take a JSON body. It does not cover the `GET` and `DELETE` routes, or the uploads that send a raw file body (`uploadMedia`, `importBundleZip`).

## No-code option: the Taskade MCP server

Mastra's `MCPClient` (in `@mastra/mcp`) can also connect to Taskade. You write no tools, and the agent gets every tool of the Taskade MCP server. The MCP server works on every Taskade plan, Free included.

The hosted server is `https://www.taskade.com/mcp`. It signs in with OAuth or with a personal access token in the `Authorization` header. `MCPClient` sends the token like this:

```typescript
import { MCPClient } from '@mastra/mcp';

const mcp = new MCPClient({
  servers: {
    taskade: {
      url: new URL('https://www.taskade.com/mcp'),
      requestInit: { headers: { Authorization: `Bearer ${process.env.TASKADE_API_KEY}` } },
    },
  },
});

const tools = await mcp.listTools();
```

The local package [`@taskade/mcp-server`](https://www.npmjs.com/package/@taskade/mcp-server) runs on stdio:

```typescript
const mcp = new MCPClient({
  servers: {
    taskade: {
      command: 'npx',
      args: ['-y', '@taskade/mcp-server'],
      env: { TASKADE_API_KEY: process.env.TASKADE_API_KEY ?? '' },
    },
  },
});
```

Version 1.0.0 and later versions of the local package forward each request to the hosted server, so the same plans apply. With `args: ['-y', '@taskade/mcp-server', '--legacy']`, it serves the tools of version 0.2, which work with a personal access token on any plan.

Use `@taskade/mastra` when you want a small, fixed set of tools with bounded replies on any Taskade plan. Only `taskadePromptAgent` uses AI credits. Use the MCP server when you want every Taskade tool.

## Develop

```bash
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run build
```

The tests mock `fetch` and send no network request. One test runs a Mastra agent with a scripted model that calls `taskadeListWorkspaces`. The `mastra-taskade` job in [`ci.yml`](https://github.com/taskade/integrations/blob/master/.github/workflows/ci.yml) runs the same steps, then the type check and the tests again with the lowest `@mastra/core` and `zod` versions of the peer ranges.

To release, a maintainer bumps `version` in `package.json`, adds the notes to `CHANGELOG.md`, merges, then pushes the tag `mastra-taskade-v<version>` from `master`. [`publish-mastra-taskade.yml`](https://github.com/taskade/integrations/blob/master/.github/workflows/publish-mastra-taskade.yml) checks that the tag matches the version and is on `master`, then tests, builds and packs the package in a job with no publish rights. A second job publishes only that tarball to npm with provenance.

## Links

- [Taskade](https://www.taskade.com)
- [Taskade API docs](https://www.taskade.com/docs)
- [Taskade MCP server](https://www.taskade.com/mcp)
- [Mastra tools](https://mastra.ai/docs/agents/using-tools)

## License

MIT
