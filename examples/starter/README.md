# Taskade Public API Starter

This folder is a plain Node.js project with no runtime dependencies. It runs on Node.js 20 or later with no install step (`fetch`, `node:crypto`, `node:http` and `node:test`), and shows the two core integration calls directly against the public [Taskade API](https://www.taskade.com/docs):

| File | What it does | Endpoint |
|---|---|---|
| [`trigger.mjs`](trigger.mjs) | Registers a signed webhook for one event, verifies `X-Taskade-Signature-V2` and `X-Taskade-Timestamp` on a local HTTP server, prints each payload, and deletes the webhook on exit | [`POST /api/v2/webhooks`](https://www.taskade.com/docs/actions/webhooks-post) · `DELETE /api/v2/webhooks/{id}` |
| [`action.mjs`](action.mjs) | Creates a Markdown task at the end of a project, the same call that the Zapier Create Task action uses | [`POST /api/v1/projects/{projectId}/tasks`](https://www.taskade.com/docs/rest/task-create) |

## Requirements and plan limits

- **Node.js 20 or later.** No `npm install` step is needed.
- **Taskade Pro plan or higher for `trigger.mjs`.** Per the [Taskade webhooks guide](https://www.taskade.com/docs/guides/webhooks), the signed webhook API (`POST /api/v2/webhooks`) requires a Taskade Pro plan or higher (on Free and Starter plans, the API answers HTTP `402`) and only delivers events to an **HTTPS** target URL.
- `action.mjs` works on any plan with a personal access token.

## Steps

### 1. Get a personal access token and a project ID

1. In Taskade, open [**Settings > API**](https://www.taskade.com/settings/api) and create a personal access token (`tskdp_...`).
2. Open a test project in Taskade and copy the project ID from its URL (`https://www.taskade.com/d/<PROJECT_ID>`).
3. For `trigger.mjs`, make sure that the email of your Taskade account is verified. Webhook registration answers HTTP `403` until it is.
4. Copy `.env.example` to `.env` in this folder and fill in `TASKADE_TOKEN` and `PROJECT_ID`:

```bash
cp .env.example .env
```

### 2. Run the action (`action.mjs`)

Create a task in your test project:

```bash
node action.mjs "Review Q4 launch checklist"
```

It prints the new `taskId` and `projectId` as JSON.

### 3. Start an HTTPS tunnel for the webhook receiver

Because Taskade sends webhook deliveries only to an `https://` URL, forward a public HTTPS URL to local port `3000` (for example with `cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000`), then set `WEBHOOK_URL` in `.env`:

```ini
WEBHOOK_URL=https://your-tunnel.example.com/webhook
WEBHOOK_EVENT=comment.created
PORT=3000
```

Supported events in the [webhooks guide](https://www.taskade.com/docs/guides/webhooks#supported-events): `comment.created`, `task.due`, `task.assigned`, `project.created`, `project.assigned` and `project.joined`.

### 4. Run the trigger (`trigger.mjs`) and see a delivery

Start the receiver in one terminal:

```bash
node trigger.mjs
```

Now trigger the subscribed event in Taskade. For example, create a task with `node action.mjs "Follow up with the client"` and add a comment to that task in Taskade (when `WEBHOOK_EVENT=comment.created`). Taskade sends a signed `POST` to your HTTPS URL, `trigger.mjs` verifies `X-Taskade-Signature-V2` and `X-Taskade-Timestamp` (rejecting signatures older than 5 minutes), and prints the JSON delivery payload.

Press `Ctrl+C` when finished; `trigger.mjs` deletes the webhook registration with `DELETE /api/v2/webhooks/{id}` before exiting.

## Run the tests

The test suite mocks `fetch` and checks signature verification locally, so it needs no network access and no Taskade token:

```bash
node --test starter.test.mjs
```
