import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';

import { createTask } from './action.mjs';
import {
  createDeliveryServer,
  deleteWebhook,
  isValidSignature,
  registerWebhook,
} from './trigger.mjs';

const TARGET_URL = 'https://hooks.example.com/taskade';
const ENCODED_DELETE_URL = `https://www.taskade.com/api/v2/webhooks/${encodeURIComponent(TARGET_URL)}`;

const signV2 = (secret, timestamp, body) =>
  `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;

const signV1 = (secret, body) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

function mockFetch(status, jsonBody) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => jsonBody,
    };
  };
  return { fetchImpl, calls };
}

describe('action.mjs: createTask', () => {
  it('posts a Markdown task to /api/v1/projects/{projectId}/tasks and returns its ID', async () => {
    const { fetchImpl, calls } = mockFetch(200, {
      ok: true,
      item: [{ id: '099630d4-267e-4b22-894b-08b69f3a4d79' }],
    });

    const result = await createTask({
      token: 'token',
      projectId: 'A1b2C3d4E5f6G7h8',
      content: 'Send the proposal',
      fetchImpl,
    });

    assert.deepEqual(result, {
      taskId: '099630d4-267e-4b22-894b-08b69f3a4d79',
      projectId: 'A1b2C3d4E5f6G7h8',
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://www.taskade.com/api/v1/projects/A1b2C3d4E5f6G7h8/tasks');
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].headers.Authorization, 'Bearer token');
    assert.deepEqual(JSON.parse(calls[0].body), {
      tasks: [
        {
          contentType: 'text/markdown',
          content: 'Send the proposal',
          placement: 'beforeend',
        },
      ],
    });
  });

  it('surfaces the Taskade error message when the API rejects the request', async () => {
    const { fetchImpl } = mockFetch(404, { ok: false, message: 'Project not found' });

    await assert.rejects(
      () =>
        createTask({
          token: 'token',
          projectId: 'A1b2C3d4E5f6G7h8',
          content: 'Send the proposal',
          fetchImpl,
        }),
      /Project not found/,
    );
  });
});

describe('trigger.mjs: webhook registration and signature verification', () => {
  it('registers a signed webhook with POST /api/v2/webhooks and deletes it by encoded URL', async () => {
    const sub = mockFetch(200, {
      ok: true,
      webhook: { id: TARGET_URL },
      secret: 'whsec_test',
    });

    const registered = await registerWebhook({
      token: 'token',
      targetUrl: TARGET_URL,
      event: 'comment.created',
      fetchImpl: sub.fetchImpl,
    });

    assert.deepEqual(registered, {
      secret: 'whsec_test',
      targetUrl: TARGET_URL,
      event: 'comment.created',
    });
    assert.equal(sub.calls[0].url, 'https://www.taskade.com/api/v2/webhooks');
    assert.equal(sub.calls[0].method, 'POST');
    assert.deepEqual(JSON.parse(sub.calls[0].body), {
      targetUrl: TARGET_URL,
      events: ['comment.created'],
    });

    const unsub = mockFetch(200, { ok: true, deleted: true });
    await deleteWebhook({
      token: 'token',
      targetUrl: TARGET_URL,
      fetchImpl: unsub.fetchImpl,
    });
    assert.equal(unsub.calls[0].url, ENCODED_DELETE_URL);
    assert.equal(unsub.calls[0].method, 'DELETE');
  });

  it('rejects non-HTTPS target URLs and surfaces the 402 plan error on Free accounts', async () => {
    const { fetchImpl } = mockFetch(402, {
      ok: false,
      message: 'Webhooks require a Pro plan or higher.',
    });

    await assert.rejects(
      () =>
        registerWebhook({
          token: 'token',
          targetUrl: 'http://hooks.example.com/taskade',
          fetchImpl,
        }),
      /https:\/\/ URL/,
    );

    await assert.rejects(
      () =>
        registerWebhook({
          token: 'token',
          targetUrl: TARGET_URL,
          fetchImpl,
        }),
      /Pro plan or higher/,
    );
  });

  it('accepts valid V2 signatures and rejects wrong secrets, replays, and V1-only headers', () => {
    const body = JSON.stringify({ projectId: 'A1b2C3d4E5f6G7h8', nodeText: 'Follow up' });
    const ts = '1800000000';
    const now = 1800000000;

    assert.equal(isValidSignature('whsec_test', body, ts, signV2('whsec_test', ts, body), now), true);
    assert.equal(
      isValidSignature('whsec_test', body, ts, signV2('whsec_other', ts, body), now),
      false,
    );
    assert.equal(
      isValidSignature('whsec_test', body, ts, signV2('whsec_test', ts, body), now + 301),
      false,
    );
    assert.equal(isValidSignature('whsec_test', body, ts, signV1('whsec_test', body), now), false);
  });

  it('delivers verified HTTP POST payloads to onDelivery and answers 401 on bad signatures', async () => {
    const received = [];
    const fixedNow = 1800000000;
    const server = createDeliveryServer({
      secret: 'whsec_test',
      onDelivery: (payload) => received.push(payload),
      nowSeconds: () => fixedNow,
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}/webhook`;
      const payload = {
        projectName: 'Customer Projects',
        projectId: 'A1b2C3d4E5f6G7h8',
        nodeId: '099630d4-267e-4b22-894b-08b69f3a4d79',
        nodeText: 'Follow up with the client',
      };
      const rawBody = JSON.stringify(payload);
      const ts = String(fixedNow);

      const okRes = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Taskade-Timestamp': ts,
          'X-Taskade-Signature-V2': signV2('whsec_test', ts, rawBody),
        },
        body: rawBody,
      });
      assert.equal(okRes.status, 200);
      assert.deepEqual(received, [payload]);

      const badRes = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Taskade-Timestamp': ts,
          'X-Taskade-Signature-V2': signV2('whsec_wrong', ts, rawBody),
        },
        body: rawBody,
      });
      assert.equal(badRes.status, 401);
      assert.equal(received.length, 1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('answers 401 until a secret from a function is set, then accepts signed deliveries', async () => {
    let secret = null;
    const fixedNow = 1800000000;
    const received = [];
    const server = createDeliveryServer({
      secret: () => secret,
      onDelivery: (payload) => received.push(payload),
      nowSeconds: () => fixedNow,
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      const rawBody = JSON.stringify({ nodeText: 'Follow up' });
      const ts = String(fixedNow);
      const send = () =>
        fetch(`http://127.0.0.1:${port}/webhook`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Taskade-Timestamp': ts,
            'X-Taskade-Signature-V2': signV2('whsec_test', ts, rawBody),
          },
          body: rawBody,
        });

      assert.equal((await send()).status, 401);
      secret = 'whsec_test';
      assert.equal((await send()).status, 200);
      assert.equal(received.length, 1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
