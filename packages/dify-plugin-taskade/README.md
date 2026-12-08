# Taskade

**Author:** [Taskade](https://www.taskade.com)
**Version:** 0.1.0
**Type:** Tool plugin
**Source:** https://github.com/taskade/integrations (folder `packages/dify-plugin-taskade`)
**Contact:** support@taskade.com

Taskade is an AI-native workspace where Taskade Genesis turns one prompt into a live, hosted app with AI agents and automations.

With this plugin, Dify agents, chatflows and workflows can read and write your Taskade workspaces, projects and tasks, create a project from Markdown, and prompt your Taskade AI agents. The plugin uses one Taskade personal access token.

## Tools

| Tool | What it does | Taskade API operation |
|---|---|---|
| List Workspaces | Lists the workspaces and folders that you can access, with their IDs | `listSpaces` |
| List Projects | Lists the projects in a workspace or folder. Optional filter: open or completed | `listProjects` |
| List Tasks | Lists the tasks in a project, with the parent of each subtask. Optional filter: open or completed. Reads up to 1000 tasks for each call, and can continue after a task ID | `listTasks` |
| Get Project as Markdown | Reads a whole project as Markdown | `exportProject` |
| Create Task | Adds a task at the end of a project. The text can use Markdown | `createTask` |
| Complete Task | Marks a task as complete. A repeating task moves to its next due date instead | `completeTask` |
| Create Project from Markdown | Creates a project in a workspace or folder. The first heading becomes the project name, and the list items become tasks. Optional view: list, table, board, calendar or mind map | `createProject` |
| List AI Agents | Lists the AI agents in a workspace or folder | `listAgents` |
| Prompt AI Agent | Sends a message to a Taskade AI agent and returns its answer | `promptAgent` |

Each tool calls the [Taskade Action API v2](https://www.taskade.com/docs) at `https://www.taskade.com/api/v2`.

## Setup

1. Sign in to [Taskade](https://www.taskade.com). If you do not have an account, create one. API calls work on every Taskade plan.
2. Open [Settings > API](https://www.taskade.com/settings/api) and create a personal access token. The token starts with `tskdp_`.
3. In Dify, install the Taskade plugin from the [Dify Marketplace](https://marketplace.dify.ai/plugin/taskade/taskade).
4. Open **Tools > Taskade > Authorize**, and paste the token. The plugin checks the token with one read-only call that lists your workspaces.

The token can do what your Taskade account can do in each workspace. To stop the access, delete the token in Taskade under Settings > API.

## Usage

- **Agent:** add the Taskade tools to an Agent app. Then ask, for example, "List my open tasks in the Website Launch project" or "Create a project with a checklist for next week's launch".
- **Workflow:** call **List Workspaces** one time to get a workspace ID. Give that ID to **List Projects**, then give a project ID to **List Tasks**, **Get Project as Markdown** or **Create Task**.
- **Read a project into a prompt:** **Get Project as Markdown** returns the project as text, so the next LLM node can summarize it or answer questions about it.
- **Ask a Taskade AI agent:** call **List AI Agents** with a workspace ID, then **Prompt AI Agent** with the same workspace ID, the agent ID and your message.

Write actions change real data. **Create Task**, **Complete Task** and **Create Project from Markdown** write to your Taskade workspace. **Prompt AI Agent** uses the Taskade AI credits of your account. Add a human review step in Dify if an action needs approval.

## Connection requirements

- The plugin needs outbound HTTPS access to `www.taskade.com`. It calls no other host.
- It works on Dify Cloud and on self-hosted Dify 1.14.0 or later. The plugin uses `dify_plugin` 0.11.1, and the compatibility table of that SDK gives Dify 1.14.0 as the minimum for SDK 0.8.1 and later.
- The Taskade API allows 40 requests per 60 seconds for each IP address. If the API answers `429`, the tool error tells you how many seconds to wait.
- A call times out after 30 seconds. **Prompt AI Agent** waits up to 110 seconds for the answer.

## Errors

An API error comes back as a tool error that names the operation, the HTTP status and the message of the API, for example `Taskade API listTasks failed with HTTP 404 NOT_FOUND: Document not found`. The error never contains the token.

## Links

- Taskade: https://www.taskade.com
- Dify Marketplace page: https://marketplace.dify.ai/plugin/taskade/taskade
- API docs: https://www.taskade.com/docs
- OpenAPI spec of the Action API v2: https://www.taskade.com/api/documentation/v2/json
- Hosted MCP server: https://www.taskade.com/mcp
- Privacy policy of this plugin: [PRIVACY.md](PRIVACY.md)
- Taskade privacy policy: https://www.taskade.com/privacy
- Source and issues: https://github.com/taskade/integrations
- Support: support@taskade.com
