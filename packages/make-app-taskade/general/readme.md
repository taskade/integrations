# Taskade

[Taskade](https://www.taskade.com) is an AI-native workspace for projects, tasks, AI agents, and automations. With the Taskade app you can create and update tasks, build projects from Markdown or templates, prompt Taskade AI agents, and start scenarios when something happens in Taskade.

## Connect Taskade to Make

The app has two connection types:

- **Taskade** (OAuth2): sign in to Taskade and allow access. This is the recommended connection.
- **Taskade (personal access token)**: create a token in Taskade under [Settings > API](https://www.taskade.com/settings/api), and paste it into the connection. The token starts with `tskdp_`.

## Triggers

The **Watch** modules start a scenario as soon as the event occurs in Taskade:

- Watch tasks due
- Watch new comments
- Watch task assignments
- Watch new projects
- Watch project assignments
- Watch new project members

Webhooks are available on the Taskade Pro plan and higher. You can limit a webhook to some workspaces and folders. A workspace does not include its folders, so add the folder IDs too.

## Actions and searches

- Tasks: Create a task, Update a task, Complete a task, Move a task, Assign a task, Set a task date, Set a task note, Set a task custom field, Delete a task, List tasks
- Projects: Create a project, Create a project from a template, Copy a project, Get a project, List projects
- AI agents: Prompt an AI agent, Generate an AI agent, List AI agents
- Other: Make an API call, for any operation of the [Taskade Public API](https://www.taskade.com/api/documentation/v2)
