# @taskade/mastra

Taskade tools for [Mastra](https://mastra.ai) agents. Taskade is an AI-native workspace where Taskade Genesis turns one prompt into a live, hosted app with AI agents and automations.

The tools call the [Taskade Action API v2](https://www.taskade.com/docs) with a personal access token. A Mastra agent can then read and write the workspaces, projects, tasks and AI agents of your Taskade account.

## Install

```bash
npm install @taskade/mastra @mastra/core zod
```

The package needs Node.js 22.13 or later, `@mastra/core` 1.x and `zod` 3.25 or 4.

## Set the API key

1. Create a personal access token in Taskade under [Settings > API](https://www.taskade.com/settings/api). The token starts with `tskdp_`.
2. Put it in the `TASKADE_API_KEY` environment variable, for example in your `.env` file:

   ```bash
   TASKADE_API_KEY=tskdp_your_token_here
   ```

You can also pass the key in code: `createTaskadeTools({ apiKey })`. The tools read the key on the first call, not when you create them.

## Add the tools to an agent

```typescript
import { Agent } from '@mastra/core/agent';
import { createTaskadeTools } from '@taskade/mastra';

export const taskadeAgent = new Agent({
  id: 'taskade-agent',
  name: 'Taskade agent',
  instructions:
    'You help the user plan work in Taskade. Call taskade-list-workspaces first to get a workspace ID.',
  model: 'provider/model-name', // a model ID that Mastra supports
  tools: createTaskadeTools(),
});
```

To give the agent only some tools, pick them by key:

```typescript
const { taskadeListProjects, taskadeGetProjectMarkdown } = createTaskadeTools();
```

## Tools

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
- `taskade-list-tasks` takes a `limit` of 1 to 100. When more tasks follow, the reply has `hasMore: true` and a `nextCursor` to pass as `after`.
- `taskade-get-project-markdown` and `taskade-prompt-agent` take `maxCharacters` (default 20000, at most 100000). The reply has `totalCharacters` and `truncated`.

### Errors

When the API refuses a call, the tool throws a `TaskadeApiError` with the operation, the HTTP status, the API error code and the API message, for example `Taskade API exportProject failed with HTTP 404 NOT_FOUND: Document not found`. The message never contains the API key. The agent reads the message and can try again.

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

`createTaskadeClient(options)` returns the client that the tools use. Call `client.call(operation, body)` for any other operation of the [Action API v2](https://www.taskade.com/api/documentation/v2/json).

## No-code option: the Taskade MCP server

Mastra's `MCPClient` (in `@mastra/mcp`) can also connect to Taskade. You write no tools, and the agent gets every tool of the Taskade MCP server. The MCP server works with workspaces on a paid Taskade plan.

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

Version 1.0.0 of the local package forwards each request to the hosted server, so it needs a paid plan too. With `args: ['-y', '@taskade/mcp-server', '--legacy']`, it serves the tools of version 0.2, which work with a personal access token on any plan.

Use `@taskade/mastra` when you want a small, fixed set of tools with bounded replies on any Taskade plan. Use the MCP server when you want every Taskade tool.

## Develop

```bash
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run build
```

The tests mock `fetch` and send no network request. One test runs a Mastra agent with a scripted model that calls `taskade-list-workspaces`.

## Links

- [Taskade](https://www.taskade.com)
- [Taskade API docs](https://www.taskade.com/docs)
- [Taskade MCP server](https://www.taskade.com/mcp)
- [Mastra tools](https://mastra.ai/docs/agents/using-tools)

## License

MIT
