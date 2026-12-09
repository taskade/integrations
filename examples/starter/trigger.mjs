import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

import { loadDotEnv } from './action.mjs';

export const TASKADE_API_V2_BASE = 'https://www.taskade.com/api/v2';

/** Deliveries older than 5 minutes fail verification so captured requests cannot be replayed. */
export const MAX_SIGNATURE_AGE_SECONDS = 300;

const MAX_BODY_BYTES = 1024 * 1024;

/**
 * Checks `X-Taskade-Signature-V2` and `X-Taskade-Timestamp` on a webhook delivery.
 * Taskade signs `<X-Taskade-Timestamp>.<raw JSON body>` with HMAC-SHA256:
 * `sha256=` + hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`)).
 */
export function isValidSignature(
  secret,
  rawBody,
  timestamp,
  header,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  if (!secret || !header || !timestamp || !/^\d+$/.test(String(timestamp))) {
    return false;
  }
  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_SIGNATURE_AGE_SECONDS) {
    return false;
  }
  const digest = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(`sha256=${digest}`);
  const headerBuffer = Buffer.from(String(header));
  return (
    expectedBuffer.length === headerBuffer.length && timingSafeEqual(expectedBuffer, headerBuffer)
  );
}

/** The webhook ID in `DELETE /api/v2/webhooks/{id}` is the URL-encoded target URL. */
export function webhookDeletePath(targetUrl) {
  return `${TASKADE_API_V2_BASE}/webhooks/${encodeURIComponent(targetUrl)}`;
}

/**
 * Registers a signed webhook for one event with `POST /api/v2/webhooks` and returns
 * the one-time signing secret. Requires a Taskade Pro plan or higher and an HTTPS URL.
 */
export async function registerWebhook({
  token,
  targetUrl,
  event = 'comment.created',
  spaceIds,
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    throw new Error('Missing TASKADE_TOKEN');
  }
  if (!targetUrl || !targetUrl.startsWith('https://')) {
    throw new Error('WEBHOOK_URL must be an https:// URL');
  }

  const body = {
    targetUrl,
    events: [event],
    ...(Array.isArray(spaceIds) && spaceIds.length > 0 ? { spaceIds } : {}),
  };

  const response = await fetchImpl(`${TASKADE_API_V2_BASE}/webhooks`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    const message = data?.message ?? `Taskade API answered HTTP ${response.status}`;
    throw new Error(message);
  }
  if (typeof data.secret !== 'string' || !data.secret) {
    throw new Error('Taskade API did not return a signing secret');
  }

  return { secret: data.secret, targetUrl, event };
}

/**
 * Deletes a registered webhook with `DELETE /api/v2/webhooks/{id}`, where `{id}` is the
 * URL-encoded target URL.
 */
export async function deleteWebhook({ token, targetUrl, fetchImpl = globalThis.fetch }) {
  const response = await fetchImpl(webhookDeletePath(targetUrl), {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok === false) {
    const message = data?.message ?? `Taskade API answered HTTP ${response.status}`;
    throw new Error(message);
  }

  return data;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Creates a local HTTP server that verifies `X-Taskade-Signature-V2` and
 * `X-Taskade-Timestamp` on incoming `POST` deliveries and passes each parsed JSON
 * payload to `onDelivery`. `secret` can be a function, so the server can listen before the
 * webhook registration returns the signing secret.
 */
export function createDeliveryServer({
  secret,
  onDelivery = (payload) => console.log(JSON.stringify(payload, null, 2)),
  nowSeconds,
}) {
  return createServer(async (req, res) => {
    const sendJson = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (req.method !== 'POST') {
      sendJson(405, { ok: false, message: 'Method not allowed' });
      return;
    }

    let rawBody;
    try {
      rawBody = await readRawBody(req);
    } catch {
      sendJson(413, { ok: false, message: 'Payload too large' });
      return;
    }

    const signature = req.headers['x-taskade-signature-v2'];
    const timestamp = req.headers['x-taskade-timestamp'];
    const currentSeconds = nowSeconds ? nowSeconds() : Math.floor(Date.now() / 1000);
    const currentSecret = typeof secret === 'function' ? secret() : secret;

    if (!isValidSignature(currentSecret, rawBody, timestamp, signature, currentSeconds)) {
      sendJson(401, { ok: false, message: 'Invalid signature' });
      return;
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      sendJson(400, { ok: false, message: 'Invalid JSON body' });
      return;
    }

    onDelivery(payload);
    sendJson(200, { ok: true });
  });
}

async function main() {
  loadDotEnv();
  const token = process.env.TASKADE_TOKEN?.trim();
  const targetUrl = process.env.WEBHOOK_URL?.trim();
  const event = process.env.WEBHOOK_EVENT?.trim() || 'comment.created';
  const port = Number(process.env.PORT || 3000);

  // Listen first, so a busy port fails before a webhook is registered.
  let secret = null;
  const server = createDeliveryServer({ secret: () => secret });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve());
  });

  try {
    ({ secret } = await registerWebhook({ token, targetUrl, event }));
  } catch (error) {
    server.close();
    throw error;
  }

  console.log(
    `Listening on http://127.0.0.1:${port} for "${event}" deliveries sent to ${targetUrl}. Press Ctrl+C to stop and delete the webhook.`,
  );

  let cleanedUp = false;
  const shutdown = async () => {
    if (cleanedUp) {
      return;
    }
    cleanedUp = true;
    await new Promise((resolve) => server.close(() => resolve()));
    try {
      await deleteWebhook({ token, targetUrl });
      console.log(`Deleted webhook registration for ${targetUrl}.`);
    } catch (error) {
      console.error(`Failed to delete webhook: ${error.message}`);
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
