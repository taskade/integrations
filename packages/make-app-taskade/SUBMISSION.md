# Make app review: handoff

This file is the complete handoff to deploy, test, publish, and submit the Taskade app for the Make app review. Do the steps in order. The app already exists in Make: app ID `taskade-b3pzod`, zone `us1` (`https://us1.make.com`). `makecomapp.json` pairs this folder with that app.

The steps follow the Make developer documentation:

- [App review prerequisites](https://developers.make.com/custom-apps-documentation/app-review/prerequisites)
- [Request app review](https://developers.make.com/custom-apps-documentation/app-review/request-app-review)
- [App visibility](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)
- [Deploy changes from a local app](https://developers.make.com/custom-apps-documentation/get-started/choose-how-to-build-your-custom-app/apps-sdk/local-development-for-apps/deploy-changes-from-local-app-to-make-app)
- [API key](https://help.make.com/api-key) (Make Help Center)

## 0. Before you start

| You need | Why |
|---|---|
| The Make account that owns `taskade-b3pzod` | A custom app has one owner account. Only that account can deploy, publish, and request the review ([Develop apps collaboratively](https://developers.make.com/custom-apps-documentation/get-started/choose-how-to-build-your-custom-app/apps-sdk/develop-apps-collaboratively)). |
| The Make organization of that account on a paid plan | Since 2026-12-03, Make allows custom app editing only for organizations on a paid plan and for selected partners. On the Free plan, every edit fails with `423` "Editing custom apps is temporarily paused" ([Make status](https://status.make.com/incidents/t75kqkbrj09y)). |
| VS Code with the [Make Apps Editor](https://marketplace.visualstudio.com/items?itemName=Integromat.apps-sdk) extension | It deploys this folder to the app. |
| A Taskade account on the Pro plan or higher, with a verified email | Watch modules need webhooks (Pro or higher). Only a verified account can create an OAuth2 application. |
| A second Taskade account, member of the same test workspace | Taskade sends comment and assignment events only to the person who gets the notification, never for your own action. |
| A test workspace with no personal data | Make reviewers read the scenario logs. |

## 1. Merge order

1. Merge the pull request that changes this folder into `master`. The `Make app` check (`node packages/make-app-taskade/test/validate.mjs`) must be green.
2. Pull `master`. Deploy only from `master`, so that the app in Make and this folder stay the same.

Issue #33 stays open until Make approves the app.

## 2. Deploy the current source

1. Sign in to `https://us1.make.com` with the owner account of the app.
2. Create a Make API token: click your profile icon and select **Profile**. Open the **API access** tab and click **API token**.
   - Organization: the organization that holds the app. A token works only for its organization and its zone.
   - Scopes: `sdk-apps:read` and `sdk-apps:write`.
   - Expiration: 7 days is enough for this work.
3. Save the token in `packages/make-app-taskade/.secrets/apikey`. The `.secrets/` folder is in `.gitignore`. Never commit it.
4. Open the repository in VS Code. Right-click `packages/make-app-taskade/makecomapp.json` and select **Deploy to Make**. Select the origin **Taskade (us1)**.
5. If the extension asks how to pair a component, select the remote component with the same name. Do not select **create new**: every component is already paired.
6. In Make, open **Custom apps** > **Taskade**. Check that it lists 25 modules, 8 RPCs, 6 webhooks, and 2 connections, and that the module labels are in sentence case (for example **Watch new projects**, **Make an API call**).
7. Open the app settings. Check the label `Taskade`, the description `Create tasks and projects, prompt AI agents, and react to Taskade events.`, and the icon. If the icon is missing, upload `assets/icon-512.png` (512 x 512 PNG, dark glyph on a transparent background).

If the deploy fails with `423`, the organization is not on a paid plan (see section 0). If it fails with `401`, the token expired or belongs to another organization or zone.

## 3. Create the Taskade OAuth2 application for Make

1. Sign in to Taskade with the company account that owns integrations. Open **Settings > API > OAuth2 Applications** and create an application:

   | Field | Value |
   |---|---|
   | Name | `Make` |
   | Description | `Official Taskade app for Make` |
   | Homepage URL | `https://www.make.com` |
   | Redirect URL | `https://www.make.com/oauth/cb/app` |
   | Logo | Leave empty |

   Taskade compares the redirect URL exactly. Copy it with no trailing slash. One Taskade account can hold at most 5 OAuth2 applications.
2. Copy the client ID and the client secret.

## 4. Enter the common data

1. In Make, open **Custom apps** > **Taskade** > **Connections** > **Taskade** (the OAuth2 connection, not the personal access token one).
2. Open the **Common data** tab and enter:

   ```json
   { "clientId": "<client ID>", "clientSecret": "<client secret>" }
   ```

3. Save. The common data stays in Make. `makecomapp.json` sets `common: null` for both connections, so a deploy never reads or writes it. Never put these values in this repository.

## 5. Test with scenarios

Build each scenario by hand in the scenario editor of the owner account. Use the custom app **Taskade** (the one with the custom app tag). Name each scenario as in the headings below, so that the review form can link them.

### 5.1 Connections

| Step | Look for |
|---|---|
| In any Taskade module, add a **Taskade** connection and sign in to Taskade | The Taskade consent page shows the application `Make`. The new connection shows `@<your handle>` after its name. |
| Add a **Taskade (personal access token)** connection with a token from Taskade **Settings > API** (it starts with `tskdp_`) | The connection shows `@<your handle>`. |
| Add one more token connection with a wrong token | The error `[401] Taskade rejected the personal access token. Create a new token in Taskade under Settings > API.` |

### 5.2 Scenario A: all actions in one chain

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

### 5.3 Scenario B: searches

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

### 5.4 Scenario C: one scenario for each Watch module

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
6. Leave the scenario and its webhook in place for the review. After approval, delete the webhook on the Make **Webhooks** page, and check that Taskade **Settings > API** no longer lists it.

### 5.5 Scenario C2: workspace filter

1. Add **Watch new projects** and create a new webhook. In **Workspaces**, select the test workspace. Leave **Folder IDs** empty.
2. Turn the scenario on.
3. Create a project in the test workspace (not in a folder). Look for: one bundle.
4. Create a project in a folder of that workspace. Look for: no bundle. A workspace does not include its folders. To get folder events, add the folder ID to **Folder IDs**.

### 5.6 Scenario D: an API error

1. Add **Get a project**. The Project field opens in map mode. Enter `doesNotExist0000`.
2. Click **Run once**. Look for: the module fails with an error that starts with `[404]`.

### 5.7 Before the review

- Run every scenario again right before you request the review, and after every fix: A, B, and D with **Run once**, and C and C2 by making each event happen again in Taskade. Make keeps logs for a limited time only.
- Delete test connections that you do not use in a scenario (for example the connection with the wrong token).
- Copy the URL of each scenario from the browser address bar. The review form needs them.

## 6. Review prerequisites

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
| Each module is in a test scenario | Section 5: A has 16 modules, B has 3, C has 6. |
| No test modules or test connections left | Section 5.7. Make cannot delete a component of a published app. |

## 7. Publish

The steps follow [Request app review](https://developers.make.com/custom-apps-documentation/app-review/request-app-review). Do not use the Community app form (`f.make.com/submit-your-app`). That form lists a partner app with no Make review, and users must install it from an invite link.

1. Check that the app has no test module, RPC, webhook, or connection that you do not want to keep.
2. Open **Custom apps** > **Taskade** > **Review (New)**. Under **Publishing**, click **Publish app**.

> **Warning:** Publishing cannot be undone. After you publish, you cannot delete the app, make it private again, or delete any module or other component. To retire a component later, rename it to `[DO NOT USE] ...` and hide it ([App visibility](https://developers.make.com/custom-apps-documentation/create-your-first-app/app-visibility)).

## 8. Make each module visible

1. Open the **Modules** tab of the app.
2. Make all 25 modules visible. A hidden module keeps working in existing scenarios, but it is not in the module picker of a new scenario.

## 9. Request the review

Under **Publishing**, click **Prepare for review**, and fill in the form:

| Field | Value | Who gives it |
|---|---|---|
| Author name | The name of the person who maintains the app | A person |
| Your relationship to the vendor | Select the option that says you are the vendor (Taskade builds this app) | Prepared |
| Apply for the Make Solution Partner program | Leave it clear, unless Taskade decided to apply | A person |
| Company name (ISV) | `Taskade` | Prepared |
| Company logo | `assets/icon-512.png` (PNG, transparent background, dark pixels) | Prepared |
| Support contact: Name | The name of the support contact | A person |
| Support contact: Email | `hello@taskade.com`, or the support address the company prefers. Make sends support and maintenance requests here. | A person confirms |
| Test scenarios | The URLs of scenario A, scenario B, the six scenarios C, and scenario C2 | Section 5.7 |
| Scenario with an API error | The URL of scenario D | Section 5.7 |
| API documentation link | `https://www.taskade.com/api/documentation/v2` | Prepared |
| Software homepage | `https://www.taskade.com` | Prepared |
| Categories | At least one category, with one subcategory for each. For example Productivity, with To-do Lists and Team Collaboration. | A person confirms |
| Rights and compliance | Read both declarations and select both | A person |

When the checklist on the right shows **Ready to submit**, click **Submit for review**. **Review history** on the same tab shows the stage. Make sends its findings by email. After each fix: merge, deploy (section 2), run the scenarios again (section 5.7), and reply to the email.

## 10. After approval

- Make gives the owner account a development version of the app (the one with the custom app tag). Deploy every later change there first, and test it with **Run once**.
- Changes to modules, connections, RPCs, webhooks, the theme, or the logo of an approved app need Make approval. Open the **Review** tab, update the form with links to scenarios that show the change, and submit it ([Approval of changes](https://developers.make.com/custom-apps-documentation/app-maintenance/updating-your-app/approved-apps/approval-of-changes-in-approved-app)).
- Make asks for an API checkup every six months, and sends validated user issues by email. If an issue stays open, Make can fix the app itself ([Terms of approved app maintenance](https://developers.make.com/custom-apps-documentation/app-maintenance/terms-of-approved-app-maintenance)).

## Known limits

- Webhooks need the Taskade Pro plan or higher. On other plans, attach fails with 402 and the error message says so.
- The workspace filter of a webhook matches the space of the event exactly. A workspace does not include its folders, so the webhook also takes a list of folder IDs.
- An all-day date in Set a task date is read in the timezone of the Make profile. A date with a time is sent in the Timezone field, or in UTC.
- Make cannot check the `X-Taskade-Signature` header, because a Make webhook does not expose the raw body. The dedicated webhook URL is secret to the scenario.
- Set a task date sends the start date. To set a date range, use Make an API call with the method `POST`, the URL `/v2/setTaskDate`, and a `start` and `end` object.
- Update a task and Set a task note take one line of text. The API rejects line breaks there.
