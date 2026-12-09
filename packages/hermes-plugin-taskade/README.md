# Taskade for Hermes Agent

Taskade is an AI-native workspace where Taskade Genesis turns one prompt into a live, hosted app with AI agents and automations.

This package connects [Hermes Agent](https://github.com/NousResearch/hermes-agent) to your Taskade workspaces through the hosted Taskade MCP server, `https://www.taskade.com/mcp`. It is an Agent Plugins v1 package with configuration only (`plugin.json` and `mcp.json`). It has no local code.

## What you can do

- List your workspaces, folders, projects and tasks, and read a project.
- Create, update, complete, move and delete tasks, with dates, notes, assignees and custom fields.
- Create, copy, rename and complete projects, and add custom fields.
- Create, update and prompt AI agents, and give them projects as knowledge.
- Create, list, run, turn on, turn off and edit automations.
- Read and edit the files of a Taskade Genesis app, and ask Taskade EVE to build or change an app.

The server sends its tool list when Hermes connects. The public list is at [`/.well-known/mcp/tools.json`](https://www.taskade.com/.well-known/mcp/tools.json). The [hosted MCP guide](https://www.taskade.com/docs/mcp/hosted-mcp) describes each tool.

## Requirements

- Hermes Agent 0.23.0 or later.
- A Taskade account. The hosted MCP server works on every plan, Free included. The plan of the workspace sets how many MCP calls each person can make in a day.

## Install

```bash
hermes plugins install taskade/integrations/packages/hermes-plugin-taskade
hermes plugins enable taskade
```

Hermes installs a portable package disabled, so the second command turns it on.

## Sign in

Use a personal access token, or sign in with OAuth.

### Personal access token

A token works with no browser, for example on a server or in a cron job.

1. In Taskade, open [Settings > API](https://www.taskade.com/settings/api) and create a personal access token. It starts with `tskdp_`.
2. Run `hermes plugins config taskade` and paste the token.

Hermes keeps the token in the `.env` file of your profile as `TASKADE_API_KEY`. You can also add the line `TASKADE_API_KEY=tskdp_your_token_here` to that file yourself. If the token is not set, Hermes does not connect to the server and names the missing variable.

### OAuth

Add this entry to the `config.yaml` file of your Hermes profile:

```yaml
mcp_servers:
  taskade:
    url: https://www.taskade.com/mcp
    auth: oauth
    trust: untrusted
```

Then run `hermes mcp login taskade`. Hermes opens your browser to sign in to Taskade, then stores and refreshes the token. This entry replaces the token header of the package. Keep `trust: untrusted` in it, so that Hermes still asks before each call.

## Try it

Start a chat in Hermes and ask:

```text
List my Taskade workspaces.
```

Hermes asks you to approve the call, then shows your workspaces.

## Before you install

- Every tool call goes over HTTPS to `www.taskade.com` and acts on the workspaces of the account that signed in, with the role of that account. The results go into the chat, so they reach your model provider.
- Write tools create, change and delete projects, tasks, AI agents, automations and app files.
- `prompt_agent`, `run_flow` and `build_app` use the AI credits or the automation runs of the workspace plan.
- The package marks the server `trust: untrusted`. Hermes asks before each Taskade tool call, and you approve it once, for the session, or always. Where nobody can answer, for example in a cron job, Hermes refuses the call, unless you approved that tool with Always before.
- Hermes sends the token only in the `Authorization` header to `www.taskade.com`. A token can do everything that your account can do. If a token leaks, delete it in Settings > API and create a new one.
- The tool list comes from the server when Hermes connects. A pinned commit of this package does not fix that list.
- The package runs no commands, reads no local files, sends no telemetry, starts no background process and does not update itself.

## Check the package

Run the check that the Hermes plugin catalog runs:

```bash
hermes plugins validate packages/hermes-plugin-taskade --install-deps
```

## License

[MIT](LICENSE)
