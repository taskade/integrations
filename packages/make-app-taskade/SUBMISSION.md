# Make app: test scenarios and review checklist

This file is a test plan for the Taskade app for Make, and the list of Make review rules that the app meets. You can run the test plan on your own Make app after you deploy this folder to it (see [README.md](README.md#deploy-changes)).

The checklist follows the Make developer documentation:

- [App review prerequisites](https://developers.make.com/custom-apps-documentation/app-review/prerequisites)
- [Request app review](https://developers.make.com/custom-apps-documentation/app-review/request-app-review)
- [App visibility](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)

## Before you test

| You need | Why |
|---|---|
| This folder deployed to your Make app | The scenarios use the modules of this source. |
| A Taskade account on the Pro plan or higher | Watch modules need webhooks, which need Pro or higher. |
| A second Taskade account, member of the same test workspace | Taskade sends comment and assignment events only to the person who gets the notification, never for your own action. |
| A test workspace with no personal data | Make reviewers read the scenario logs. |
| For the **Taskade** (OAuth2) connection: an OAuth2 application of your own in Taskade | The **Client ID** help of the connection names the redirect URL. See [Taskade authentication](https://docs.taskade.com/developers/authentication). The **Taskade (personal access token)** connection needs no application. |

## Test scenarios

Build each scenario by hand in the scenario editor of your Make organization. Use the custom app **Taskade** that you deployed. Name each scenario as in the headings below.

### Connections

| Step | Look for |
|---|---|
| In any Taskade module, add a **Taskade** connection and sign in to Taskade | The Taskade consent page shows the name of your OAuth2 application. The new connection shows `@<your handle>` after its name. |
| Add a **Taskade (personal access token)** connection with a token from Taskade **Settings > API** (it starts with `tskdp_`) | The connection shows `@<your handle>`. |
| Add one more token connection with a wrong token | The error `[401] Taskade rejected the personal access token. Create a new token in Taskade under Settings > API.` |

### Scenario A: all actions in one chain

Use the **Taskade** (OAuth2) connection in every module. Click **Run once**. Every module must end with a green check.

| # | Module | Fields |
|---|---|---|
| 1 | Create a project | Workspace: the test workspace. Content: `# Make review test project` and a second line `- Seed task` |
| 2 | Create a task | Project: map `1. Project ID`. Text: `Task from Make` |
| 3 | Update a task | Project: `1. Project ID`. Task: map `2. Task ID`. Text: `Task from Make, updated` |
| 4 | Set a task note | Project: `1. Project ID`. Task: `2. Task ID`. Note: `Note from Make` |
| 5 | Set a task date | Project: `1. Project ID`. Task: `2. Task ID`. Date: `{{addDays(now; 1)}}`. All day: Yes |
| 6 | Set a task custom field | A test project that has a custom field of type Text, one of its tasks, and that field. Value type: Text. Value: `Set by Make` |
| 7 | Assign a task | Project: `1. Project ID`. Task: `2. Task ID`. Assignees: your own handle |
| 8 | Create a task | Project: `1. Project ID`. Text: `Move target` |
| 9 | Move a task | Project: `1. Project ID`. Task: `2. Task ID`. Target task: `8. Task ID`. Position: After (sibling below) |
| 10 | Complete a task | Project: `1. Project ID`. Task: `2. Task ID` |
| 11 | Delete a task | Project: `1. Project ID`. Task: `8. Task ID` |
| 12 | Copy a project | Project: `1. Project ID`. Workspace: the test workspace. Project title: `Make review test copy` |
| 13 | Get a project | Project: `12. Project ID` |
| 14 | Create a project from a template | Workspace: the test workspace. Template: any template in the list |
| 15 | Generate an AI agent | Workspace: the test workspace. Description: `An agent that sums up project updates in three short bullet points.` |
| 16 | Prompt an AI agent | Workspace: the test workspace. AI agent: map `15. AI agent ID`. Prompt: `Say hello in five words.` |
| 17 | Make an API call | URL: `/v2/listSpaces`. Method: `POST`. Body: `{}` |

Look for: module 13 outputs Icon, Completed, Archived, Workspace color, and Tags. Module 16 outputs a Response. Module 17 outputs status code 200 and a list of workspaces. In Taskade, the test project shows `Task from Make, updated` as complete, with its note, date, and assignee.

Generate an AI agent and Prompt an AI agent use Taskade AI credits.

### Scenario B: searches

Use the **Taskade (personal access token)** connection here, so that the logs show both connections. List tasks reads 1000 tasks in each request, so the paging test needs a project with more than 1000 tasks. Create it once:

1. Run this command to print the Markdown of a project with 1050 tasks:

   ```bash
   node -e "console.log(['# Paging test', ...Array.from({ length: 1050 }, (_, i) => '- Task ' + (i + 1))].join('\\n'))"
   ```

2. In a separate scenario, run **Create a project** once with that text in **Content** and the test workspace.

Then build scenario B:

| # | Module | Fields |
|---|---|---|
| 1 | Get a project | Project: the paging test project |
| 2 | Router | Three routes |
| 3 | List tasks (route 1) | Project: the same project. Limit: `1100` |
| 4 | List projects (route 2) | Workspace: the test workspace. Limit: `10` |
| 5 | List AI agents (route 3) | Workspace: the test workspace. Limit: `10` |

Click **Run once**. Look for: List tasks returns all 1050 tasks as bundles, and its log shows two requests to `/v2/listTasks` (the second one has `after`). Each search sits at the end of its route.

### Scenario C: one scenario for each Watch module

Make six scenarios. Each holds one Watch module and nothing else: Watch tasks due, Watch new comments, Watch task assignments, Watch new projects, Watch project assignments, Watch new project members.

For each one:

1. Add the Watch module and click **Create a webhook**. Leave **Workspaces** and **Folder IDs** empty. Select the **Taskade** connection.
2. In Taskade, open **Settings > API**. Look for: the new webhook is in the list.
3. Turn the scenario on.
4. Make the event happen in Taskade:

   | Module | Event |
   |---|---|
   | Watch tasks due | Assign a task in the test workspace to yourself, give it a due date and time a few minutes ahead, and wait until it is due |
   | Watch new comments | The second account comments on a task in a project you are a member of |
   | Watch task assignments | The second account assigns a task to you |
   | Watch new projects | Create a project in the test workspace |
   | Watch project assignments | The second account assigns a project to you |
   | Watch new project members | The second account joins one of your projects |

5. Look for: the scenario history shows one run with one bundle for each event.
6. Delete the webhook on the Make **Webhooks** page when you no longer need it. Look for: Taskade **Settings > API** no longer lists it. Keep it while a review of your app runs.

### Scenario C2: workspace filter

1. Add **Watch new projects** and create a new webhook. In **Workspaces**, select the test workspace. Leave **Folder IDs** empty.
2. Turn the scenario on.
3. Create a project in the test workspace (not in a folder). Look for: one bundle.
4. Create a project in a folder of that workspace. Look for: no bundle. A workspace does not include its folders. To get folder events, add the folder ID to **Folder IDs**.

### Scenario D: an API error

1. Add **Get a project**. The Project field opens in map mode. Enter `doesNotExist0000`.
2. Click **Run once**. Look for: the module fails with an error that starts with `[404]`.

### Before you request a review

- Run every scenario again right before you request the review, and after every fix: A, B, and D with **Run once**, and C and C2 by making each event happen again in Taskade. Make keeps logs for a limited time only.
- Delete test connections that you do not use in a scenario (for example the connection with the wrong token).
- Copy the URL of each scenario from the browser address bar. The Make review form asks for links to the test scenarios and to one scenario with an API error.

## Review prerequisites

| Make requirement | Status in this app |
|---|---|
| The app uses a web service that Make does not integrate yet | An unofficial community app exists (`make.com/en/integrations/taskade-community`). Say in the review form that this is the official app from the vendor. |
| Modules call the service API and do not copy Make tools | Done: every module calls the Public API v2. |
| The API has its own domain | Done: `www.taskade.com`. |
| The connection asks only for the credentials it needs | Done: OAuth2 (client ID and secret are optional advanced fields), or one token. |
| Base and connections sanitize secrets | Done: `log.sanitize` on the base, on every token request, and on webhook attach (`response.body.secret`). |
| Base and connections handle errors | Done: the base maps 400, 401, 402, 403, 404, 429, and a default message. The token connection maps 401. Both connections have a default message. The OAuth2 token and refresh requests show the OAuth error of Taskade. |
| The connection calls an API endpoint and rejects bad credentials | Done: `GET /oauth2/ping` returns the handle, or 401. |
| Correct module labels and descriptions | Done: sentence case labels (Watch new projects, Create a task, Get a project, List tasks, Make an API call). Descriptions use the Make formats (Triggers when, Creates a new, Returns information about, Returns a list of, Sends a custom API call to Taskade). |
| Modules in groups, in order | Done: Triggers first, then Tasks, Projects, and AI agents in read, create, update, delete order, then Other. |
| Get, update, and delete modules map the item ID | Done: the item select of these modules has `"mode": "edit"`. |
| One universal module with a relative URL | Done: Make an API call takes a path that starts with `/`, for example `/v2/listSpaces`. The host `https://www.taskade.com/api` is fixed, so the token cannot go to another host. |
| Interfaces match the output | Done: each interface lists the fields of the API response, and `test/validate.mjs` checks that every sample key is in the interface. |
| Dates are formatted in parameters and typed in interfaces | Done: Set a task date uses `formatDate()`. Due dates in Watch tasks due are `date` fields. |
| Searches, triggers, and RPCs have a limit and use pagination | Done for searches and RPCs: an optional `limit` parameter (default 10) or `response.limit`, cursor paging for tasks (1000 tasks for each request, the API maximum), page paging for projects, members, and templates. Instant triggers produce one bundle per webhook call, so they have no limit. |
| Each module is in a test scenario | [Test scenarios](#test-scenarios): A has 16 modules, B has 3, C has 6. |
| No test modules or test connections left | [Before you request a review](#before-you-request-a-review). Make cannot delete a component of a published app. |

## Publish and review

These steps follow [Request app review](https://developers.make.com/custom-apps-documentation/app-review/request-app-review).

- Publishing cannot be undone. After you publish, you cannot delete the app, make it private again, or delete a module or other component ([App visibility](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)). Remove test components before you publish.
- After you publish, make each module visible on the **Modules** tab. A hidden module is not in the module picker of a new scenario.
- Request the review on the **Review (New)** tab of your app, with links to the test scenarios above.
- Changes to an approved app need Make approval ([Approval of changes](https://developers.make.com/custom-apps-documentation/app-maintenance/updating-your-app/approved-apps/approval-of-changes-in-approved-app)).

## Known limits

- Webhooks need the Taskade Pro plan or higher. On other plans, attach fails with 402 and the error message says so.
- The workspace filter of a webhook matches the space of the event exactly. A workspace does not include its folders, so the webhook also takes a list of folder IDs.
- An all-day date in Set a task date is read in the timezone of the Make profile. A date with a time is sent in the Timezone field, or in UTC.
- Make cannot check the `X-Taskade-Signature` header, because a Make webhook does not expose the raw body. The dedicated webhook URL is secret to the scenario.
- Set a task date sends the start date. To set a date range, use Make an API call with the method `POST`, the URL `/v2/setTaskDate`, and a `start` and `end` object.
- Update a task and Set a task note take one line of text. The API rejects line breaks there.
