import { createHmac } from 'crypto';
import { Bundle, ZObject } from 'zapier-platform-core';

import CreateTask from '../creates/createTask';
import {
  isValidSignature,
  NewComment,
  NewProject,
  ProjectAssigned,
  ProjectJoined,
  TaskAssigned,
} from '../triggers/publicWebhook';

// The walk-through in docs/build-a-trigger-and-an-action.md points at these tests.
// They run each perform function with a stand-in for the Zapier `z` object, so
// they need no network and no Taskade account.

const createFakeErrorClass = () =>
  class extends Error {
    code?: string;
    status?: number;
    constructor(message?: string, code?: string, errorStatus?: number) {
      super(message);
      this.code = code;
      this.status = errorStatus;
    }
  };

const fakeZ = (json: unknown, status = 200) => {
  const calls: Array<{ url: string; method: string; body?: string; skipThrowForStatus?: boolean }> = [];
  const FakeError = createFakeErrorClass();
  const z = {
    request: async (options: { url: string; method: string; body?: string; skipThrowForStatus?: boolean }) => {
      calls.push(options);
      if (status >= 400 && !options.skipThrowForStatus) {
        throw new FakeError(`Unexpected status code ${status}`, 'ResponseError', status);
      }
      return { status, json };
    },
    errors: {
      Error: FakeError,
    },
  } as unknown as ZObject;
  return { z, calls };
};

const fakeZSequence = (responses: Array<{ status?: number; json: unknown }>) => {
  const calls: Array<{ url: string; method: string; body?: string; skipThrowForStatus?: boolean }> = [];
  const FakeError = createFakeErrorClass();
  let index = 0;
  const z = {
    request: async (options: { url: string; method: string; body?: string; skipThrowForStatus?: boolean }) => {
      calls.push(options);
      const next = responses[Math.min(index, responses.length - 1)];
      index += 1;
      const status = next.status ?? 200;
      if (status >= 400 && !options.skipThrowForStatus) {
        throw new FakeError(`Unexpected status code ${status}`, 'ResponseError', status);
      }
      return { status, json: next.json };
    },
    errors: {
      Error: FakeError,
    },
  } as unknown as ZObject;
  return { z, calls };
};

const fakeBundle = (fields: Record<string, unknown>) =>
  ({ authData: { access_token: 'token' }, inputData: {}, meta: {}, ...fields }) as unknown as Bundle;

const sign = (secret: string, timestamp: string, rawBody: string) =>
  `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;

const signV1 = (secret: string, rawBody: string) =>
  `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;

const TARGET_URL = 'https://hooks.zapier.com/hooks/standard/1/abc/';
const ENCODED_TARGET_URL = encodeURIComponent(TARGET_URL);

describe('trigger: new_comment', () => {
  it('subscribes the Zap URL through POST /api/v2/webhooks and keeps the secret', async () => {
    const { z, calls } = fakeZ({
      ok: true,
      webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
      secret: 'whsec_test_123',
    });
    const result = await NewComment.operation.performSubscribe(
      z,
      fakeBundle({ targetUrl: TARGET_URL }),
    );
    expect(result).toEqual({
      ok: true,
      webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
      secret: 'whsec_test_123',
      targetUrl: TARGET_URL,
    });
    expect(calls[0].url).toBe('https://www.taskade.com/api/v2/webhooks');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].skipThrowForStatus).toBe(true);
    expect(JSON.parse(calls[0].body ?? '{}')).toEqual({
      targetUrl: TARGET_URL,
      events: ['comment.created'],
    });
  });

  it('surfaces the 402 error when subscribing on a Free or Starter plan', async () => {
    const { z } = fakeZ(
      { ok: false, message: 'Webhooks require a Pro plan or higher.' },
      402,
    );
    await expect(
      NewComment.operation.performSubscribe(z, fakeBundle({ targetUrl: TARGET_URL })),
    ).rejects.toMatchObject({
      message: 'Webhooks require a Pro plan or higher.',
      code: 'payment_required',
      status: 402,
    });
  });

  it('preserves HTTP status and Taskade error code on a 403 subscribe error', async () => {
    const { z } = fakeZ(
      { ok: false, code: 'forbidden', message: 'Missing webhooks scope.' },
      403,
    );
    await expect(
      NewComment.operation.performSubscribe(z, fakeBundle({ targetUrl: TARGET_URL })),
    ).rejects.toMatchObject({
      message: 'Missing webhooks scope.',
      code: 'forbidden',
      status: 403,
    });
  });

  it('throws when POST /api/v2/webhooks succeeds without a signing secret', async () => {
    const { z } = fakeZ({
      ok: true,
      webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
    });
    await expect(
      NewComment.operation.performSubscribe(z, fakeBundle({ targetUrl: TARGET_URL })),
    ).rejects.toMatchObject({
      code: 'missing_secret',
      status: 502,
    });
  });

  it('deletes and retries once when the target URL is already registered', async () => {
    const { z, calls } = fakeZSequence([
      { status: 409, json: { ok: false, message: 'Webhook already exists' } },
      { status: 200, json: { ok: true, deleted: true } },
      {
        status: 200,
        json: {
          ok: true,
          webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
          secret: 'whsec_retry_456',
        },
      },
    ]);
    const result = await NewComment.operation.performSubscribe(
      z,
      fakeBundle({ targetUrl: TARGET_URL }),
    );
    expect(result).toEqual({
      ok: true,
      webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
      secret: 'whsec_retry_456',
      targetUrl: TARGET_URL,
    });
    expect(calls).toHaveLength(3);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe('https://www.taskade.com/api/v2/webhooks');
    expect(calls[1].method).toBe('DELETE');
    expect(calls[1].url).toBe(`https://www.taskade.com/api/v2/webhooks/${ENCODED_TARGET_URL}`);
    expect(calls[2].method).toBe('POST');
    expect(calls[2].url).toBe('https://www.taskade.com/api/v2/webhooks');
  });

  it('surfaces the recovery DELETE failure without retrying when deleting a duplicate fails', async () => {
    const { z, calls } = fakeZSequence([
      { status: 409, json: { ok: false, message: 'Webhook already exists' } },
      { status: 403, json: { ok: false, code: 'forbidden', message: 'Missing webhooks scope.' } },
      { status: 409, json: { ok: false, message: 'Webhook already exists' } },
    ]);
    await expect(
      NewComment.operation.performSubscribe(z, fakeBundle({ targetUrl: TARGET_URL })),
    ).rejects.toMatchObject({
      message: 'Missing webhooks scope.',
      code: 'forbidden',
      status: 403,
    });
    expect(calls).toHaveLength(2);
    expect(calls[0].method).toBe('POST');
    expect(calls[1].method).toBe('DELETE');
  });

  it('retries creation when recovery DELETE returns 404 because the webhook is already gone', async () => {
    const { z, calls } = fakeZSequence([
      { status: 409, json: { ok: false, message: 'Webhook already exists' } },
      { status: 404, json: { ok: false, message: 'Webhook not found' } },
      {
        status: 200,
        json: {
          ok: true,
          webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
          secret: 'whsec_after_404',
        },
      },
    ]);
    const result = await NewComment.operation.performSubscribe(
      z,
      fakeBundle({ targetUrl: TARGET_URL }),
    );
    expect(result).toEqual({
      ok: true,
      webhook: { id: TARGET_URL, url: TARGET_URL, events: ['comment.created'] },
      secret: 'whsec_after_404',
      targetUrl: TARGET_URL,
    });
    expect(calls).toHaveLength(3);
  });

  it('unsubscribes through DELETE /api/v2/webhooks/{id} using the encoded target URL', async () => {
    const { z, calls } = fakeZ({ ok: true, deleted: true });
    await NewComment.operation.performUnsubscribe(
      z,
      fakeBundle({ subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' } }),
    );
    expect(calls[0].url).toBe(`https://www.taskade.com/api/v2/webhooks/${ENCODED_TARGET_URL}`);
    expect(calls[0].method).toBe('DELETE');
    expect(calls[0].skipThrowForStatus).toBe(true);
    expect(calls[0].body).toBeUndefined();
  });

  it('treats DELETE 404 as already removed when unsubscribing', async () => {
    const { z, calls } = fakeZ({ ok: false, message: 'Webhook not found' }, 404);
    const result = await NewComment.operation.performUnsubscribe(
      z,
      fakeBundle({ subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' } }),
    );
    expect(result).toEqual({ ok: true, deleted: false });
    expect(calls[0].url).toBe(`https://www.taskade.com/api/v2/webhooks/${ENCODED_TARGET_URL}`);
    expect(calls[0].method).toBe('DELETE');
    expect(calls[0].skipThrowForStatus).toBe(true);
  });

  it('surfaces non-404 HTTP errors when unsubscribing', async () => {
    const { z } = fakeZ(
      { ok: false, code: 'forbidden', message: 'Missing webhooks scope.' },
      403,
    );
    await expect(
      NewComment.operation.performUnsubscribe(
        z,
        fakeBundle({ subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' } }),
      ),
    ).rejects.toMatchObject({
      message: 'Missing webhooks scope.',
      code: 'forbidden',
      status: 403,
    });
  });

  it('falls back to bundle.targetUrl when unsubscribing with no subscribeData', async () => {
    const { z, calls } = fakeZ({ ok: true, deleted: true });
    await NewComment.operation.performUnsubscribe(z, fakeBundle({ targetUrl: TARGET_URL }));
    expect(calls[0].url).toBe(`https://www.taskade.com/api/v2/webhooks/${ENCODED_TARGET_URL}`);
    expect(calls[0].method).toBe('DELETE');
  });

  it('still unsubscribes legacy Zaps that only hold a string or numeric hookId', async () => {
    const { z: zStr, calls: strCalls } = fakeZ({ ok: true });
    await NewComment.operation.performUnsubscribe(zStr, fakeBundle({ subscribeData: { hookId: 'hook-1' } }));
    expect(strCalls[0].url).toBe('https://www.taskade.com/api/v2/unsubscribeWebhook');
    expect(strCalls[0].method).toBe('POST');
    expect(JSON.parse(strCalls[0].body ?? '{}')).toEqual({ hookId: 'hook-1' });

    const { z: zNum, calls: numCalls } = fakeZ({ ok: true });
    await NewComment.operation.performUnsubscribe(zNum, fakeBundle({ subscribeData: { hookId: 42 } }));
    expect(numCalls[0].url).toBe('https://www.taskade.com/api/v2/unsubscribeWebhook');
    expect(numCalls[0].method).toBe('POST');
    expect(JSON.parse(numCalls[0].body ?? '{}')).toEqual({ hookId: 42 });
  });

  it('accepts a signed delivery with Zapier Http- prefixed headers', async () => {
    const { z } = fakeZ({});
    const delivery = NewComment.operation.sample;
    const rawBody = JSON.stringify(delivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await NewComment.operation.perform(
      z,
      fakeBundle({
        cleanedRequest: delivery,
        subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
        rawRequest: {
          content: rawBody,
          headers: {
            'Http-X-Taskade-Timestamp': timestamp,
            'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
          },
        },
      }),
    );
    expect(result).toEqual([delivery]);
  });

  it('ignores unsigned cleanedRequest fields when a signed rawRequest.content body is verified', async () => {
    const { z } = fakeZ({});
    const signedDelivery = NewComment.operation.sample;
    const rawBody = JSON.stringify(signedDelivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await NewComment.operation.perform(
      z,
      fakeBundle({
        cleanedRequest: {
          ...signedDelivery,
          commentBody: 'unsigned query override',
          injectedQueryParam: 'evil',
        },
        subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
        rawRequest: {
          content: rawBody,
          headers: {
            'Http-X-Taskade-Timestamp': timestamp,
            'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
          },
        },
      }),
    );
    expect(result).toEqual([signedDelivery]);
  });

  it('rejects a signed delivery whose rawRequest.content is not a JSON object', async () => {
    const { z } = fakeZ({});
    const timestamp = String(Math.floor(Date.now() / 1000));
    for (const rawBody of ['not-json', JSON.stringify(['array-payload'])]) {
      await expect(
        NewComment.operation.perform(
          z,
          fakeBundle({
            cleanedRequest: NewComment.operation.sample,
            subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
            rawRequest: {
              content: rawBody,
              headers: {
                'Http-X-Taskade-Timestamp': timestamp,
                'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
              },
            },
          }),
        ),
      ).rejects.toMatchObject({ code: 'invalid_payload', status: 400 });
    }
  });

  it('rejects a signed delivery when X-Taskade-Signature-V2 is wrong', async () => {
    const { z } = fakeZ({});
    const delivery = NewComment.operation.sample;
    const rawBody = JSON.stringify(delivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    await expect(
      NewComment.operation.perform(
        z,
        fakeBundle({
          cleanedRequest: delivery,
          subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
          rawRequest: {
            content: rawBody,
            headers: {
              'X-Taskade-Timestamp': timestamp,
              'X-Taskade-Signature-V2': sign('whsec_wrong', timestamp, rawBody),
            },
          },
        }),
      ),
    ).rejects.toMatchObject({ message: 'Invalid webhook signature.', status: 401 });
  });

  it('falls back to JSON.stringify(cleanedRequest) when rawRequest.content is absent', async () => {
    const { z } = fakeZ({});
    const delivery = NewComment.operation.sample;
    const rawBody = JSON.stringify(delivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await NewComment.operation.perform(
      z,
      fakeBundle({
        cleanedRequest: delivery,
        subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
        rawRequest: {
          headers: {
            'Http-X-Taskade-Timestamp': timestamp,
            'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
          },
        },
      }),
    );
    expect(result).toEqual([delivery]);
  });

  it('rejects a replayed delivery older than 5 minutes and a v1-only delivery missing V2 and timestamp headers', async () => {
    const { z } = fakeZ({});
    const delivery = NewComment.operation.sample;
    const rawBody = JSON.stringify(delivery);
    const expired = String(Math.floor(Date.now() / 1000) - 3600);
    await expect(
      NewComment.operation.perform(
        z,
        fakeBundle({
          cleanedRequest: delivery,
          subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
          rawRequest: {
            content: rawBody,
            headers: {
              'x-taskade-timestamp': expired,
              'x-taskade-signature-v2': sign('whsec_test_123', expired, rawBody),
            },
          },
        }),
      ),
    ).rejects.toMatchObject({ status: 401 });

    await expect(
      NewComment.operation.perform(
        z,
        fakeBundle({
          cleanedRequest: delivery,
          subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
          rawRequest: {
            content: rawBody,
            headers: {
              'x-taskade-signature': signV1('whsec_test_123', rawBody),
            },
          },
        }),
      ),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('turns an unsigned legacy delivery into one trigger result when no secret is stored', async () => {
    const { z } = fakeZ({});
    const delivery = NewComment.operation.sample;
    const result = await NewComment.operation.perform(z, fakeBundle({ cleanedRequest: delivery }));
    expect(result).toEqual([delivery]);
  });

  it('checks exact boundaries in isValidSignature', () => {
    const body = JSON.stringify({ projectId: 'p1' });
    const ts = '1800000000';
    const now = 1800000000;
    expect(isValidSignature('whsec_test', body, ts, sign('whsec_test', ts, body), now)).toBe(true);
    expect(isValidSignature('whsec_test', body, ts, sign('whsec_test', ts, body), now + 300)).toBe(true);
    expect(isValidSignature('whsec_test', body, ts, sign('whsec_test', ts, body), now + 301)).toBe(false);
    expect(isValidSignature('whsec_test', `${body} `, ts, sign('whsec_test', ts, body), now)).toBe(false);
    expect(isValidSignature('whsec_test', body, 'not-a-number', sign('whsec_test', ts, body), now)).toBe(false);
  });

  it('subscribes every public webhook trigger with its matching event name', async () => {
    const cases = [
      [NewComment, 'new_comment', 'comment.created'],
      [TaskAssigned, 'task_assigned', 'task.assigned'],
      [NewProject, 'new_project', 'project.created'],
      [ProjectAssigned, 'project_assigned', 'project.assigned'],
      [ProjectJoined, 'project_joined', 'project.joined'],
    ] as const;

    for (const [trigger, expectedKey, expectedEvent] of cases) {
      expect(trigger.key).toBe(expectedKey);
      const { z, calls } = fakeZ({ ok: true, secret: 'whsec_1' });
      await trigger.operation.performSubscribe(z, fakeBundle({ targetUrl: TARGET_URL }));
      expect(calls[0].url).toBe('https://www.taskade.com/api/v2/webhooks');
      expect(JSON.parse(calls[0].body ?? '{}')).toEqual({
        targetUrl: TARGET_URL,
        events: [expectedEvent],
      });
    }
  });

  it('has a sample for every output field', () => {
    for (const { key } of NewComment.operation.outputFields) {
      expect(NewComment.operation.sample).toHaveProperty(key as string);
    }
  });
});

describe('trigger: task_assigned', () => {
  const assignedNode = {
    nodeId: '3f1c2d5e-1b2a-4c3d-9e8f-0a1b2c3d4e5f',
    nodeText: 'Send the launch brief',
    isCompleted: false,
    assignees: ['lin'],
  };

  it('normalizes assignedNodes to nodes after verifying a signed delivery', async () => {
    const { z } = fakeZ({});
    const signedDelivery = {
      projectId: 'F6Rsgnp1h8sd5w5Q',
      projectName: 'Launch plan',
      assignerName: 'Ada Lovelace',
      assignedNodes: [assignedNode],
    };
    const rawBody = JSON.stringify(signedDelivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await TaskAssigned.operation.perform(
      z,
      fakeBundle({
        cleanedRequest: signedDelivery,
        subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
        rawRequest: {
          content: rawBody,
          headers: {
            'Http-X-Taskade-Timestamp': timestamp,
            'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
          },
        },
      }),
    );
    expect(result).toEqual([
      {
        projectId: 'F6Rsgnp1h8sd5w5Q',
        projectName: 'Launch plan',
        assignerName: 'Ada Lovelace',
        nodes: [assignedNode],
      },
    ]);
    expect(signedDelivery).toEqual({
      projectId: 'F6Rsgnp1h8sd5w5Q',
      projectName: 'Launch plan',
      assignerName: 'Ada Lovelace',
      assignedNodes: [assignedNode],
    });
  });

  it('normalizes the verified raw body and drops unsigned cleanedRequest fields on task_assigned', async () => {
    const { z } = fakeZ({});
    const signedDelivery = {
      projectId: 'F6Rsgnp1h8sd5w5Q',
      projectName: 'Launch plan',
      assignerName: 'Ada Lovelace',
      assignedNodes: [assignedNode],
    };
    const rawBody = JSON.stringify(signedDelivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await TaskAssigned.operation.perform(
      z,
      fakeBundle({
        cleanedRequest: {
          ...signedDelivery,
          nodes: [{ nodeId: 'spoofed', nodeText: 'Injected', isCompleted: true }],
          unsignedParam: 'query-value',
        },
        subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
        rawRequest: {
          content: rawBody,
          headers: {
            'Http-X-Taskade-Timestamp': timestamp,
            'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
          },
        },
      }),
    );
    expect(result).toEqual([
      {
        projectId: 'F6Rsgnp1h8sd5w5Q',
        projectName: 'Launch plan',
        assignerName: 'Ada Lovelace',
        nodes: [assignedNode],
      },
    ]);
  });

  it('verifies the signed assignedNodes payload before normalizing when rawRequest.content is absent', async () => {
    const { z } = fakeZ({});
    const signedDelivery = {
      projectId: 'F6Rsgnp1h8sd5w5Q',
      projectName: 'Launch plan',
      assignerName: 'Ada Lovelace',
      assignedNodes: [assignedNode],
    };
    const rawBody = JSON.stringify(signedDelivery);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const result = await TaskAssigned.operation.perform(
      z,
      fakeBundle({
        cleanedRequest: signedDelivery,
        subscribeData: { targetUrl: TARGET_URL, secret: 'whsec_test_123' },
        rawRequest: {
          headers: {
            'Http-X-Taskade-Timestamp': timestamp,
            'Http-X-Taskade-Signature-V2': sign('whsec_test_123', timestamp, rawBody),
          },
        },
      }),
    );
    expect(result).toEqual([
      {
        projectId: 'F6Rsgnp1h8sd5w5Q',
        projectName: 'Launch plan',
        assignerName: 'Ada Lovelace',
        nodes: [assignedNode],
      },
    ]);
  });

  it('preserves legacy unsigned deliveries that already use nodes', async () => {
    const { z } = fakeZ({});
    const legacyDelivery = TaskAssigned.operation.sample;
    const result = await TaskAssigned.operation.perform(
      z,
      fakeBundle({ cleanedRequest: legacyDelivery }),
    );
    expect(result).toEqual([legacyDelivery]);
  });

  it('normalizes an empty assignedNodes array and keeps existing nodes when both are present', async () => {
    const { z } = fakeZ({});
    const emptySigned = {
      projectId: 'F6Rsgnp1h8sd5w5Q',
      projectName: 'Launch plan',
      assignerName: 'Ada Lovelace',
      assignedNodes: [],
    };
    expect(
      await TaskAssigned.operation.perform(z, fakeBundle({ cleanedRequest: emptySigned })),
    ).toEqual([
      {
        projectId: 'F6Rsgnp1h8sd5w5Q',
        projectName: 'Launch plan',
        assignerName: 'Ada Lovelace',
        nodes: [],
      },
    ]);

    const bothFields = {
      projectId: 'F6Rsgnp1h8sd5w5Q',
      projectName: 'Launch plan',
      assignerName: 'Ada Lovelace',
      nodes: [assignedNode],
      assignedNodes: [],
    };
    expect(
      await TaskAssigned.operation.perform(z, fakeBundle({ cleanedRequest: bothFields })),
    ).toEqual([bothFields]);
  });
});

describe('action: create_task', () => {
  it('creates the task at the end of the project and returns its ID', async () => {
    const { z, calls } = fakeZ({ ok: true, item: [{ id: 'task-1' }] });
    const result = await CreateTask.operation.perform(
      z,
      fakeBundle({ inputData: { project_id: 'project-1', content: 'Send the proposal' } }),
    );
    expect(result).toEqual({ taskId: 'task-1', nodeID: 'task-1', document: { id: 'project-1' } });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://www.taskade.com/api/v1/projects/project-1/tasks');
    expect(JSON.parse(calls[0].body ?? '{}')).toEqual({
      tasks: [{ contentType: 'text/markdown', content: 'Send the proposal', placement: 'beforeend' }],
    });
  });

  it('splits content over 2000 characters into more than one task', async () => {
    const { z, calls } = fakeZ({ ok: true, item: [{ id: 'task-1' }] });
    const content = `${'a'.repeat(1500)} ${'b'.repeat(1500)}`;
    await CreateTask.operation.perform(z, fakeBundle({ inputData: { project_id: 'project-1', content } }));
    const { tasks } = JSON.parse(calls[0].body ?? '{}');
    expect(tasks).toHaveLength(2);
  });

  it('shows the Taskade error message when the API refuses the request', async () => {
    const { z } = fakeZ({ ok: false, message: 'Project not found' });
    await expect(
      CreateTask.operation.perform(z, fakeBundle({ inputData: { project_id: 'missing', content: 'x' } })),
    ).rejects.toThrow('Project not found');
  });

  it('treats an empty optional end date as absent', async () => {
    const { z, calls } = fakeZ({ ok: true, item: [{ id: 'task-1' }] });
    await CreateTask.operation.perform(
      z,
      fakeBundle({
        meta: { timezone: 'Etc/UTC' },
        inputData: {
          project_id: 'project-1',
          content: 'Send the proposal',
          start_date: '2026-12-20T10:00:00Z',
          end_date: '',
        },
      }),
    );
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe('https://www.taskade.com/api/v1/projects/project-1/tasks/task-1/date');
    expect(JSON.parse(calls[1].body ?? '{}')).toEqual({
      start: { date: '2026-12-20', time: '10:00:00', timezone: 'Etc/UTC' },
    });
  });

  it('uses the end date as the start when the start date is empty', async () => {
    const { z, calls } = fakeZ({ ok: true, item: [{ id: 'task-1' }] });
    await CreateTask.operation.perform(
      z,
      fakeBundle({
        meta: { timezone: 'Etc/UTC' },
        inputData: {
          project_id: 'project-1',
          content: 'Send the proposal',
          start_date: '',
          end_date: '2026-12-21T15:30:00Z',
        },
      }),
    );
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1].body ?? '{}')).toEqual({
      start: { date: '2026-12-21', time: '15:30:00', timezone: 'Etc/UTC' },
    });
  });

  it('adds no date when both optional dates are empty', async () => {
    const { z, calls } = fakeZ({ ok: true, item: [{ id: 'task-1' }] });
    await CreateTask.operation.perform(
      z,
      fakeBundle({
        meta: { timezone: 'Etc/UTC' },
        inputData: {
          project_id: 'project-1',
          content: 'Send the proposal',
          start_date: '',
          end_date: '',
        },
      }),
    );
    expect(calls).toHaveLength(1);
  });
});
