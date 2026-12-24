<p align="center">
  <img src="assets/social-preview.png" alt="Banner for taskade/integrations with the line Connect Taskade to your workflow automation tools. A Taskade automation flow shows two branches, each with a Taskade step and a Gmail step. Chips name Zapier, n8n, Make and Dify." width="640">
</p>

# Taskade Integrations: Zapier, n8n, Make, API and MCP

Taskade is an AI-native workspace where Taskade Genesis turns one prompt into a live, hosted app with AI agents and automations.

This repository is the open source code of the official Taskade app on Zapier. It also holds a Taskade app for Make, which is not listed on Make yet, and the Taskade plugin for Dify. The official Taskade node for n8n (`n8n-nodes-taskade`) has its own repository, [taskade/n8n-nodes-taskade](https://github.com/taskade/n8n-nodes-taskade). Each app calls the public [Taskade API](https://www.taskade.com/docs). Your own code can call the same API, get signed webhooks, and connect AI agents to [Taskade](https://www.taskade.com) through the hosted MCP server.

**[Use an integration](#use-an-integration)** · **[Capabilities by platform](#capabilities-by-platform)** · **[Use Taskade from an AI agent](#use-taskade-from-an-ai-agent)** · **[FAQ](#faq)** · **[Learn how it is built](docs/build-a-trigger-and-an-action.md)** · **[Add a trigger or an action](CONTRIBUTING.md)**

## What you can do

| App | Start a workflow when | Then do this in Taskade |
|---|---|---|
| Zapier | A task is due, a comment is added, a task or a project is assigned, a project is created, someone joins a project, or an AI agent is added to a folder | Create, update, complete, move, assign or delete a task, or set its due date, note or custom field. Create, copy or complete a project, or get its share link. Run, create, generate or update an AI agent, add knowledge to it, or turn on public access. Upload a file. Start a Taskade automation. Find a task, a project or an AI agent. |
| n8n | The same events, with the Taskade Trigger node | Create, update, complete, reopen, move, assign or delete a task, or set its date, note or custom field. Create, copy, complete or restore a project, or turn on its share link. Prompt or generate an AI agent, or add a project to its knowledge. Read workspaces, folders, projects, tasks and AI agents. An n8n AI Agent can call the Taskade node as a tool. |
| Make | The same events | Create, update, complete, move, assign or delete a task, or set its date, note or custom field. Create, copy or get a project. Prompt or generate an AI agent. List tasks, projects and AI agents. |

Triggers on the public webhook API need a Taskade Pro plan or higher. Actions that prompt or generate an AI agent use AI credits. [What ships today](#what-ships-today) lists every trigger, action and search by its name, and the [Zapier app reference](#zapier-app-reference) has the plan notes of the Zapier app.

## Use an integration

| Platform | Where to get it | Status |
|---|---|---|
| Zapier | [Taskade on Zapier](https://zapier.com/apps/taskade/integrations) | Live. The public version is 1.4.0. A maintainer deploys each version by hand, so the live app can lag this source. Source in [`src/`](src). |
| n8n | [`n8n-nodes-taskade` on npm](https://www.npmjs.com/package/n8n-nodes-taskade) | On npm, published from GitHub Actions with npm provenance. Self-hosted n8n installs it as a community node. On n8n 3, set the environment variable `N8N_UNVERIFIED_PACKAGES_ENABLED=true` first, because n8n 3 refuses an unverified node by default. n8n Cloud does not install an unverified node. n8n has not verified it yet, and the verification is underway: see [#17](https://github.com/taskade/integrations/issues/17). The source moved to its own repository, [taskade/n8n-nodes-taskade](https://github.com/taskade/n8n-nodes-taskade). Version 1.0.3 and later versions publish from there. [`packages/n8n-nodes-taskade`](packages/n8n-nodes-taskade) keeps the code of version 1.0.2. |
| Make | Not listed on Make yet | Source in [`packages/make-app-taskade`](packages/make-app-taskade), checked in CI. Not submitted yet: see [`SUBMISSION.md`](packages/make-app-taskade/SUBMISSION.md) and [#33](https://github.com/taskade/integrations/issues/33). |
| Dify | [Taskade on the Dify Marketplace](https://marketplace.dify.ai/plugin/taskade/taskade) | Live. Dify listed version 0.1.0 on 2026-12-07, after the merge of [langgenius/dify-plugins#4132](https://github.com/langgenius/dify-plugins/pull/4132). A tool plugin for Dify agents, chatflows and workflows. Source in [`packages/dify-plugin-taskade`](packages/dify-plugin-taskade), checked in CI. |
| Super Productivity | Not listed yet | An issue provider plugin that imports the tasks of one Taskade project into the Super Productivity desktop app, with a personal access token. Source in [`packages/super-productivity-plugin-taskade`](packages/super-productivity-plugin-taskade), checked in CI. [Version 1.0.0](https://github.com/taskade/integrations/releases/tag/super-productivity-plugin-taskade-v1.0.0) has the plugin ZIP. |

Two more platforms keep their own Taskade apps in their own repositories: [Taskade on Activepieces](https://www.activepieces.com/pieces/taskade) and [Taskade on Pipedream](https://pipedream.com/apps/taskade).

## Capabilities by platform

Each row is one area of Taskade. Each cell says what the platform can do there today. The Zapier column is the public version on Zapier. The n8n column is the version on npm. The Make column is the source in this repository. The API column uses the operation names of the [Action API v2](https://www.taskade.com/docs/actions). The [REST API v1](https://www.taskade.com/docs/rest) has most of them too.

| Area | Zapier | n8n | Make (not listed yet) | Taskade API | Hosted MCP server |
|---|---|---|---|---|---|
| Workspaces and folders | Pick them in dropdowns | List workspaces, list folders | Pick them in dropdowns | `listSpaces`, `listFolders` | List workspaces and folders, browse a workspace as a file tree |
| Projects | Create from Markdown or a template, copy, complete or restore, get the share link, find, read as Markdown | Create from Markdown or a template, copy, get, list, complete, restore, turn on the share link | Create from Markdown or a template, copy, get, list | Every operation to the left, plus `renameProject`, `archiveProject`, `exportProject`, `listProjectMembers` | Create, copy, rename, complete, share, read the full task tree |
| Tasks | Create, update, complete or reopen, move, assign, set the due date or the note, delete, find | Create, update, complete, reopen, move, assign, set the date or the note, delete, list | Create, update, complete, move, assign, set the date or the note, delete, list | Every operation to the left, plus `unassignTask`, `deleteTaskDate`, `deleteTaskNote` | Every task write of the API |
| Custom fields | Set a field value on a task | Set a field value on a task | Set a field value on a task | `listFields`, `setField` (add or rename a field), `setTaskFieldValue`, `deleteTaskFieldValue` | List fields, add or rename a field, set or clear a value |
| AI agents and their knowledge | Start a Zap when an AI agent is added to a folder. Prompt, create, generate from a description, update, find, add a project or a media file as knowledge, turn on public access | Prompt, generate from a description, get, list, add a project as knowledge | Prompt, generate from a description, list | Every operation to the left, plus `deleteAgent`, `listConversations`, `removeKnowledgeProject`, `removeKnowledgeMedia`, `updatePublicAgent` | Create, read, update, delete, prompt, read conversations, add or remove knowledge, turn on public access |
| Automations | Run Automation starts an automation that begins with a webhook trigger | No ready step | No ready step | Send a `POST` to the webhook URL of an automation ([guide](https://www.taskade.com/docs/guides/webhooks)) | List automations, run one that starts **When asked**, read its runs, turn it on or off, change step fields, create one that starts Off |
| Media | Upload a file, then add it to an AI agent by its Media ID | No ready step | No ready step | `uploadMedia`, `getMedia`, `listMedia`, `deleteMedia`, download | List and read media. No upload or delete |
| Taskade events: task due, comment added, task assigned, project created, project assigned, member joined | Instant triggers | Taskade Trigger node, with signed deliveries | Instant Watch modules | Signed webhooks: `POST /webhooks` ([guide](https://www.taskade.com/docs/guides/webhooks#webhook-registration-api)) | No. Register webhooks with the API |
| Taskade Genesis apps | No ready step | No ready step | No ready step | Export and import an app as a bundle: `exportBundle`, `importBundle`, `importBundleZip` | Read and edit the app source, ask Taskade EVE to build or change an app, copy an app kit |

For a cell that says "No ready step", the Zapier action Custom API Call and the universal module of the Make app send a signed-in request to any endpoint of the Taskade API.

Plan needs that the API enforces:

- The Taskade event triggers of Zapier, n8n and Make, `POST /webhooks`, and automations that start from a webhook need the Taskade Pro plan or higher. On other plans, the API answers `402`. The Zapier Task Due trigger does not use the public webhook API.
- Bundle export needs the Pro plan or higher.
- The hosted MCP server works on every Taskade plan, Free included. The plan sets a daily limit of MCP calls.
- A prompt to an AI agent and a generated AI agent use AI credits.

Sources: the code in this repository, the [Action API v2 spec](https://www.taskade.com/api/documentation/v2/json), the [REST API v1 spec](https://www.taskade.com/api/documentation/v1/json), and the [hosted MCP guide](https://www.taskade.com/docs/mcp/hosted-mcp).

## Use Taskade from an AI agent

The apps in this repository connect Taskade to automation platforms. An AI agent can also work in Taskade directly, through one of these paths:

- **Hosted Taskade MCP server.** Connect your MCP client to `https://www.taskade.com/mcp` and sign in with Taskade ([setup guide](https://www.taskade.com/docs/mcp/hosted-mcp)). The agent can then work with the projects, tasks, AI agents, automations and Taskade Genesis app files of each workspace, on every Taskade plan. To let the agent do the setup, give it this prompt:

  ```text
  Set up Taskade for me. Read and follow https://www.taskade.com/SKILL.md
  ```

- **Taskade CLI.** `npx @taskade/cli plug` lists the AI clients on your computer and the command to connect each one to the hosted server. Source: [`taskade/cli`](https://github.com/taskade/cli).
- **LangChain and LangGraph (Python).** [`packages/langchain-taskade`](packages/langchain-taskade) holds `langchain-taskade`, a LangChain toolkit on the Action API v2. An agent can list workspaces, projects, tasks and AI agents, read a project as Markdown, add and complete tasks, and prompt an AI agent. It is not on PyPI yet, so [install it from a clone](packages/langchain-taskade/README.md#install).
- **Mastra.** [`packages/mastra-taskade`](packages/mastra-taskade) has `@taskade/mastra`, Mastra tools for TypeScript agents on the Action API v2: workspaces, projects, tasks and AI agents. It works with a personal access token on every plan. Its `taskadePromptAgent` tool uses AI credits. It is not on npm yet.
- **Hermes Agent.** [`packages/hermes-plugin-taskade`](packages/hermes-plugin-taskade) connects Hermes Agent to the hosted Taskade MCP server, with a personal access token or OAuth. It works on every Taskade plan, Free included. The plan sets a daily limit of MCP calls. It is in the [Hermes plugin catalog](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/taskade.yaml) since 2026-12-11.
- **Public repositories.** [`taskade/mcp`](https://github.com/taskade/mcp) has the agent plugin and the local MCP server ([`@taskade/mcp-server`](https://www.npmjs.com/package/@taskade/mcp-server) on npm), and [`taskade/skills`](https://github.com/taskade/skills) has agent skills that build Taskade apps, AI agents and automations.
- **Developer docs.** [taskade.com/docs](https://www.taskade.com/docs) has the API reference, the webhook guide and the MCP guides. [`llms.txt`](https://www.taskade.com/docs/llms.txt) lists every docs page with one line each, and each page has a Markdown copy.

## Taskade Genesis and these integrations

[Taskade Genesis](https://www.taskade.com/create) builds an app from one prompt. The app reads its data from the projects of the workspace that holds it, and it runs on the AI agents and automations of that workspace. These are the same projects, tasks, custom fields, AI agents and automations that the Zapier app, the n8n node, the Make app and the Taskade API read and write. Thus one Zap or workflow can feed the app, its AI agents and its automations at the same time.

Two surfaces reach the app itself:

- **Taskade API.** `POST /exportBundle` exports an app as a bundle with its projects, AI agents, automations, templates and app source. `POST /importBundle` and `POST /importBundleZip` install a bundle in a workspace as new items. Export needs the Pro plan or higher. Refer to the [bundles guide](https://www.taskade.com/docs/guides/bundles).
- **Hosted MCP server.** An MCP client reads and edits the app source with `inspect_space` and `write_file`, and asks Taskade EVE to build or change an app. The user approves each Taskade EVE request in Taskade. Refer to the [hosted MCP guide](https://www.taskade.com/docs/mcp/hosted-mcp).

The Zapier app, the n8n node and the Make app have no step that builds an app or edits its source.

## Also available on

These platforms list Taskade in their own catalogs. Except for Dify, the code of each listing lives in the repository of that platform, not here.

| Platform | Listing | What it does |
|---|---|---|
| Dify | [Taskade on the Dify Marketplace](https://marketplace.dify.ai/plugin/taskade/taskade) | A tool plugin that reads and writes workspaces, projects and tasks, and prompts AI agents, with a personal access token. |
| Apprise | [Taskade service page](https://appriseit.com/services/taskade/) | Sends each Apprise notification to Taskade projects as a task, through a `taskade://` URL. It ships in Apprise 2.4.0 and later. |
| OOMOL | [Taskade on OOMOL](https://oomol.com/integrations/taskade/) | An Open Connector provider that gives AI agents Taskade actions, with a personal access token. |
| One | [Taskade on One](https://www.withone.ai/knowledge/taskade) | Connects AI agents to the Taskade REST API v1. Run `one add taskade` to add it. |
| MCPSvr | [Taskade entry in the MCPSvr directory](https://github.com/nanbingxyz/mcpsvr/blob/main/servers/taskade.json) | A directory entry for the local MCP server, [`@taskade/mcp-server`](https://www.npmjs.com/package/@taskade/mcp-server). |

## Recipes

Step-by-step recipes connect Taskade with Make, n8n, Square and other apps that have an API key. They use a Taskade automation and the Public Action API v2. Start at the [recipes index](recipes/README.md).

## What ships today

Every name below comes from the code in this repository. The [Zapier app reference](#zapier-app-reference) lists the Zapier keys.

| Platform | Triggers | Actions | Searches |
|---|---|---|---|
| Zapier | Task Due, New Comment, Task Assigned, New Project, Project Assigned, Member Joined Project, New AI Agent | Create Task, Complete Task, Update Task, Delete Task, Move Task, Set Task Due Date, Assign Task, Set Task Note, Set Task Custom Field, Create Project, Create Project From Template, Complete Project, Copy Project, Get Project Share Link, Run AI Agent, Create AI Agent, Generate AI Agent, Update AI Agent, Add Knowledge to AI Agent, Enable Public Agent Access, Upload File, Run Automation, Custom API Call | Find Task, Find Project, Find AI Agent, Get Project Content |
| n8n | Taskade Trigger: Task Due, Comment Created, Task Assigned, Project Created, Project Assigned, Member Joined Project | Task: Create, Update, Complete, Reopen, Delete, Move, Assign, Set Note, Set Date, Set Custom Field. Project: Create, Create From Template, Copy, Complete, Restore, Enable Share Link. Agent: Prompt, Generate, Add Project Knowledge | Task: Get Many. Project: Get, Get Many. Agent: Get, Get Many. Workspace: Get Many. Folder: Get Many |
| Make | Watch tasks due, Watch new comments, Watch task assignments, Watch new projects, Watch project assignments, Watch new project members | Create a task, Update a task, Complete a task, Delete a task, Move a task, Assign a task, Set a task date, Set a task note, Set a task custom field, Create a project, Create a project from a template, Copy a project, Get a project, Prompt an AI agent, Generate an AI agent, Make an API call | List tasks, List projects, List AI agents |

## Learn how it is built

Start with [Build a trigger and an action](docs/build-a-trigger-and-an-action.md). It walks through one real trigger and one real action of the Zapier app, file by file, and then the same for the n8n node. For a small standalone Node.js starter that runs one signed webhook trigger and one task action with no SDK or install step, see [`examples/starter`](examples/starter).

```text
src/                            the Zapier app (TypeScript)
  index.ts                      registers every trigger, action and search by its key
  authentication.ts             OAuth2 with Taskade
  client.ts                     one request helper for the v1 and v2 API
  fields.ts                     shared dropdown fields (workspace, project, task)
  triggers/                     instant triggers, and hidden triggers that fill dropdowns
  creates/                      actions
  searches/                     searches
  test/                         Jest tests
examples/starter/               plain Node.js webhook trigger and task action (no dependencies)
packages/n8n-nodes-taskade/     the n8n node up to version 1.0.2 (newer: taskade/n8n-nodes-taskade)
packages/make-app-taskade/      the Make app
packages/langchain-taskade/     the LangChain toolkit (Python)
packages/mastra-taskade/        @taskade/mastra, the Mastra tools
packages/hermes-plugin-taskade/ the Hermes Agent plugin for the hosted MCP server
packages/super-productivity-plugin-taskade/ the Super Productivity issue provider plugin
```

## Add a trigger or an action

Read [CONTRIBUTING.md](CONTRIBUTING.md). It has the setup, the commands that CI runs, how to run the Zapier app against your own Taskade account, and the rules. To ask for a trigger or an action, [open a request](https://github.com/taskade/integrations/issues/new/choose).

## What the public API offers today

Everything in this repository uses the public Taskade API, except the Zapier `task_due` trigger. If the API can do it, an integration here can do it.

| Area | Docs |
|---|---|
| Start here: every API surface and the plans that have it | [API overview](https://www.taskade.com/docs/getting-started/api-overview) |
| Sign in with a personal access token or OAuth2 | [Authentication](https://www.taskade.com/docs/getting-started/authentication) |
| Webhook events: `task.due`, `task.assigned`, `comment.created`, `project.created`, `project.assigned`, `project.joined`. Pro plan and higher. | [Webhooks guide](https://www.taskade.com/docs/guides/webhooks) · [`POST /webhooks`](https://www.taskade.com/docs/actions/webhooks-post) |
| Tasks: create, update, complete, move, assign, dates, notes, custom fields | [Create task](https://www.taskade.com/docs/actions/create-task) · [List tasks](https://www.taskade.com/docs/actions/list-tasks) |
| Projects: create, copy, templates, share links, Markdown export | [Create project](https://www.taskade.com/docs/actions/create-project) · [Export project](https://www.taskade.com/docs/actions/export-project) |
| AI agents: create, generate, prompt, knowledge, public access | [Prompt agent](https://www.taskade.com/docs/actions/prompt-agent) · [List agents](https://www.taskade.com/docs/actions/list-agents) |
| Workspaces and folders | [List spaces](https://www.taskade.com/docs/actions/list-spaces) · [List folders](https://www.taskade.com/docs/actions/list-folders) |
| Media: upload, read, list, download, delete | [Upload media](https://www.taskade.com/docs/actions/upload-media) |
| Automations: start one that begins with a webhook trigger. Pro plan and higher. | [Webhooks guide](https://www.taskade.com/docs/guides/webhooks) |
| Bundles: export or import a Taskade Genesis app or a workspace with its projects, AI agents, automations and app source. Export needs the Pro plan or higher. | [Bundles guide](https://www.taskade.com/docs/guides/bundles) · [Export bundle](https://www.taskade.com/docs/actions/export-bundle) · [Import bundle](https://www.taskade.com/docs/actions/import-bundle) |
| Full reference | [Action API v2](https://www.taskade.com/docs/actions) · [REST API v1](https://www.taskade.com/docs/rest) · [v2 OpenAPI page](https://www.taskade.com/api/documentation/v2) · [v1 OpenAPI page](https://www.taskade.com/api/documentation/v1) · [v2 spec](https://www.taskade.com/api/documentation/v2/json) · [v1 spec](https://www.taskade.com/api/documentation/v1/json) |

A new instant trigger needs a new public webhook event first. [#10](https://github.com/taskade/integrations/issues/10) tracks the events that are not public yet.

## Zapier app reference

Task Due and the five triggers on the public webhook-subscription API are instant. The triggers on the public webhook-subscription API need a Taskade Pro plan or higher. New AI Agent is a polling trigger: Zapier checks for new agents on the schedule of your Zapier plan, and it does not need Pro. Actions and searches do not need Pro. Run AI Agent and Generate AI Agent use AI credits, and Run Automation needs an automation with a webhook trigger, which also needs Pro.

| Type | Name | Key | Notes |
|---|---|---|---|
| Trigger | Task Due | `task_due` | Fires when a task is due. Uses Taskade-internal webhook routes. |
| Trigger | New Comment | `new_comment` | Public webhook-subscription API (`POST /api/v2/subscribeWebhook`) |
| Trigger | Task Assigned | `task_assigned` | Public webhook-subscription API |
| Trigger | New Project | `new_project` | Public webhook-subscription API |
| Trigger | Project Assigned | `project_assigned` | Public webhook-subscription API |
| Trigger | Member Joined Project | `project_joined` | Public webhook-subscription API |
| Trigger | New AI Agent | `new_agent` | Polling. Reads one page of 100 AI agents of one folder, one request for each poll. In a folder with more than 100 agents, only the agents of that page can start the Zap |
| Action | Create Task | `create_task` | Splits content over 2000 characters into sibling tasks |
| Action | Complete Task | `complete_task` | Can also reopen a task |
| Action | Update Task | `update_task` | |
| Action | Delete Task | `delete_task` | |
| Action | Move Task | `move_task` | |
| Action | Set Task Due Date | `set_task_date` | Can also clear the date |
| Action | Assign Task | `assign_task` | |
| Action | Set Task Note | `set_task_note` | |
| Action | Set Task Custom Field | `set_custom_field` | |
| Action | Create Project | `create_project` | From Markdown text |
| Action | Create Project From Template | `create_project_from_template` | |
| Action | Complete Project | `complete_project` | Can also restore a project |
| Action | Copy Project | `copy_project` | |
| Action | Get Project Share Link | `enable_share_link` | |
| Action | Run AI Agent | `run_agent` | Sends a prompt and returns the reply. Uses AI credits. |
| Action | Create AI Agent | `create_agent` | From a persona template |
| Action | Generate AI Agent | `generate_agent` | From a plain-language description |
| Action | Update AI Agent | `update_agent` | |
| Action | Add Knowledge to AI Agent | `add_agent_knowledge` | A project or a media file |
| Action | Enable Public Agent Access | `publish_agent` | |
| Action | Upload File | `upload_file` | Uploads a file of up to 25 MB (`POST /api/v2/uploadMedia`). Its Media ID goes to Add Knowledge to AI Agent |
| Action | Run Automation | `trigger_automation` | Starts a Taskade automation that begins with a webhook trigger |
| Action | Custom API Call | `custom_api_call` | Sends an authenticated request to any Taskade API endpoint |
| Search | Find Task | `find_task` | Reads 1,000 tasks for each request and stops at the first page with a match. Fails with a message after 20,000 tasks with no match |
| Search | Find Project | `find_project` | |
| Search | Find AI Agent | `find_agent` | |
| Search | Get Project Content | `get_project_content` | Returns the project as Markdown |

Hidden dropdown helpers (not user-facing): `get_all_spaces`, `get_all_projects`, `get_all_blocks`, `get_all_assignable_members`, `get_all_tasks`, `get_all_project_templates`, `get_all_agents`, `get_all_fields`.

Auth: OAuth2 (`www.taskade.com/oauth2/*`). The API also accepts [personal access tokens](https://www.taskade.com/settings/api) (`Authorization: Bearer tskdp_…`), which the n8n node, the Make app and local tests use.

> Note: only `task_due` still uses Taskade-internal webhook routes. The other instant triggers use the public webhook-subscription API, so other platforms can subscribe to the same events.

## Release

A merged change does not reach users by itself. [CONTRIBUTING.md](CONTRIBUTING.md#how-a-merged-change-reaches-users) has the steps for each platform. For the Zapier app, a maintainer runs them with the [Zapier Platform CLI](CONTRIBUTING.md#the-zapier-app). Since CLI version 19, its command is `zapier-platform`, not `zapier`. Sign in one time with `zapier-platform login`.

1. Bump `version` in `package.json` to a number that `zapier-platform versions` does not list yet
2. Add the release notes to `CHANGELOG.md`
3. `yarn build && zapier-platform push`
4. Test each new trigger, action and search in a Zap, then `zapier-platform promote <version>`
5. `zapier-platform migrate <old version> <new version> <percent>` moves existing users to the new version. Start with a small percent and watch `zapier-platform logs`

Deploying to the live Zapier app is a deliberate, manual step. It never happens on merge.

```bash
zapier-platform logs
zapier-platform logs --type=console
zapier-platform logs --type=http --detailed
```

## Roadmap

- Platform-agnostic operation manifest + per-platform codegen: the existing [n8n node](packages/n8n-nodes-taskade) and the Make app rendered from one source
- Move `task_due` to the public webhook API

See the [Zapier Integration Guide](https://help.taskade.com/en/articles/8958540-zapier-integration) for end-user docs.

## FAQ

### What is Taskade Genesis?

Taskade Genesis turns one prompt into a live, hosted app. The app runs on the projects, AI agents and automations of its workspace. Start at [taskade.com/create](https://www.taskade.com/create). [Taskade Genesis and these integrations](#taskade-genesis-and-these-integrations) tells how an integration reaches an app.

### What can I automate with Taskade?

You can automate tasks, projects, custom fields, AI agents and their knowledge, media, automations, Taskade events, and Taskade Genesis app bundles. [Capabilities by platform](#capabilities-by-platform) shows what Zapier, n8n, Make, the API and the MCP server can do in each area.

### Does Taskade have an API?

Yes. Taskade has a public REST API v1 and a public Action API v2, each with an OpenAPI spec ([v2](https://www.taskade.com/api/documentation/v2/json), [v1](https://www.taskade.com/api/documentation/v1/json)). Both accept a personal access token or OAuth2. The [API overview](https://www.taskade.com/docs/getting-started/api-overview) compares them.

### Does Taskade have webhooks?

Yes, in two directions. Taskade sends a signed webhook for each event in the [list of supported events](https://www.taskade.com/docs/guides/webhooks#supported-events), after you register a URL with `POST /webhooks`. Another app starts a Taskade automation with a `POST` to the webhook URL of that automation. Both need the Pro plan or higher.

### Does Taskade have an MCP server?

Yes. The hosted server is at `https://www.taskade.com/mcp`, on every Taskade plan, Free included ([guide](https://www.taskade.com/docs/mcp/hosted-mcp)). The open source local server is [`@taskade/mcp-server`](https://www.npmjs.com/package/@taskade/mcp-server), from [`taskade/mcp`](https://github.com/taskade/mcp). [Choose a Taskade MCP path](https://www.taskade.com/docs/mcp/choose) compares them.

### How do I connect Taskade to Zapier, n8n or Make?

- **Zapier:** open [Taskade on Zapier](https://zapier.com/apps/taskade/integrations) and connect your Taskade account.
- **n8n:** on self-hosted n8n, install the community node `n8n-nodes-taskade` ([steps](https://github.com/taskade/n8n-nodes-taskade#installation)). On n8n 3, set the environment variable `N8N_UNVERIFIED_PACKAGES_ENABLED=true` first. On n8n Cloud, use the [n8n recipe](recipes/n8n.md) until n8n verifies the node.
- **Make:** the Taskade app is not listed on Make yet. Use the [Make recipe](recipes/make.md).

## Related repos

- [Taskade Docs](https://github.com/taskade/docs): source for [docs.taskade.com](https://docs.taskade.com)
- [Taskade MCP](https://github.com/taskade/mcp): official MCP server ([`@taskade/mcp-server`](https://www.npmjs.com/package/@taskade/mcp-server) on npm)
- [Taskade skills](https://github.com/taskade/skills): agent skills for Taskade. Install them with `npx skills add taskade/skills`
- [Taskade CLI](https://github.com/taskade/cli): connects an AI client to the hosted MCP server, and checks the connection
- [Taskade node for n8n](https://github.com/taskade/n8n-nodes-taskade): source of `n8n-nodes-taskade`
- [Taskade GitHub Action](https://github.com/taskade/taskade-action): creates and completes Taskade tasks from a workflow
- [Taskade](https://github.com/taskade/taskade): platform home, including the Taskade Genesis AI app builder
