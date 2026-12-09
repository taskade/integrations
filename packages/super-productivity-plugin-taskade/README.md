# Taskade for Super Productivity

An issue provider plugin for [Super Productivity](https://super-productivity.com). It imports the tasks of one [Taskade](https://www.taskade.com) project into Super Productivity, with a personal access token and the [Taskade REST API v1](https://www.taskade.com/docs/rest).

Taskade is an AI-native workspace where Taskade Genesis turns one prompt into a live, hosted app with AI agents and automations.

## What it does

- **Search.** The Taskade tab of the issue provider panel finds the open tasks of the project whose text contains your search term. The plus button adds a task to Super Productivity, linked to the Taskade task.
- **Import.** With auto import on, each poll (every 10 minutes) adds the open tasks of the project that are not in Super Productivity yet to the backlog. A Taskade subtask becomes a subtask in Super Productivity when its parent task is linked.
- **Refresh.** When you complete a task in Taskade, the next refresh marks the linked task as done in Super Productivity and takes its current text.
- **Details.** The issue panel shows the task text, its state (`open` or `done`) and its note, with a link to the project in Taskade.

It does not change anything in Taskade. It reads the project and its tasks only.

Limits:

- The REST API v1 returns no change time for a task. The plugin uses a marker that changes only when a task is completed. A task that you rename or reopen in Taskade, but do not complete, is not pulled again.
- It works in the Super Productivity desktop app. The web app cannot reach the Taskade API, because the API does not answer cross-origin requests from a browser. The mobile apps are not tested.

## Install

The plugin needs Super Productivity 19.2.0 or later.

1. Download `taskade-issue-provider-<version>.zip` from the [releases of this repository](https://github.com/taskade/integrations/releases) (the tags start with `super-productivity-plugin-taskade-v`).
2. In Super Productivity, open **Settings** > **Plugins** > **Community**, click **Install from file**, choose the ZIP and confirm.
3. Turn on the plugin with its toggle.

## Connect a project

1. In Taskade, create a personal access token under [Settings > API](https://www.taskade.com/settings/api). Tokens start with `tskdp_`.
2. In Super Productivity, open the issue provider panel, click the last tab (the plus icon), and choose **Taskade** under **Setup Issue Provider**.
3. Paste the token, load your projects, and select the project. The list shows your 100 most recently viewed projects. Open a project in Taskade to move it to the top.
4. Optional: turn on the automatic import of new tasks to the backlog.
5. Save.

## Data and privacy

The plugin sends requests only to `https://www.taskade.com`. Each request carries your token. It sends the project ID and the task IDs in the request paths. Your search term stays on your device: the plugin filters the tasks there.

Super Productivity keeps the token in the settings of the integration, as it does for its built-in providers. Those settings are part of your Super Productivity data, so they are in its sync and backups. If a token leaks, delete it in Taskade under Settings > API and create a new one.

The plugin uses these endpoints of the [REST API v1](https://www.taskade.com/api/documentation/v1/json):

| Request | Used for |
|---|---|
| `GET /me/projects` | The project list in the settings |
| `GET /projects/{projectId}` | The connection test |
| `GET /projects/{projectId}/tasks` | Search, import and refresh, 1000 tasks in each page |
| `GET /projects/{projectId}/tasks/{taskId}` | The issue panel, and a refresh of one task |
| `GET /projects/{projectId}/tasks/{taskId}/note` | The note in the issue panel |

A poll sends one request for each 1000 tasks of the project. The REST API v1 has [rate limits](https://www.taskade.com/docs/rest). After a `429` answer, the next poll tries again.

## Develop

You need Node.js 22.13 or later. Run these commands in this folder. CI runs the same steps.

```bash
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test         # Vitest, with a fake HTTP client
npm run build    # dist/ and dist/taskade-issue-provider-<version>.zip
```

`npm run build` prints the SHA-256 of the ZIP. The ZIP has a fixed file order and file time, so the same source gives the same SHA-256 on every machine.

To try a change, install `dist/taskade-issue-provider-<version>.zip` in the desktop app with **Install from file**. The same plugin ID replaces the installed version. Use a test project in Taskade and a test profile in Super Productivity.

The code is in `src/provider.ts`. `src/plugin.ts` only registers it. The plugin API types come from [`@super-productivity/plugin-api`](https://www.npmjs.com/package/@super-productivity/plugin-api).

## Release

1. Bump `version` in `package.json` and in `src/manifest.json`. The build fails when they differ.
2. Merge, then push the tag `super-productivity-plugin-taskade-v<version>` from `master`.
3. [`release-super-productivity-plugin-taskade.yml`](../../.github/workflows/release-super-productivity-plugin-taskade.yml) checks the tag, tests, builds, and creates a GitHub release with the ZIP. The log and the release notes show the SHA-256.
4. To list the plugin in the app, or to update the listing, open a pull request in [super-productivity/super-productivity](https://github.com/super-productivity/super-productivity) that changes the entry in `src/assets/community-plugins.json`: `version`, `downloadUrl` and `sha256`. Refer to [Get listed in the app](https://github.com/super-productivity/super-productivity/blob/master/docs/plugin-development.md#get-listed-in-the-app).

## License

[MIT](LICENSE)
