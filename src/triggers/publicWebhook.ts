import { createHmac, timingSafeEqual } from 'crypto';
import { Bundle, ZObject } from 'zapier-platform-core';

import { ApiResponse, parseOk, request } from '../client';

/** A delivery older than this fails verification so captured requests cannot be replayed. */
export const MAX_SIGNATURE_AGE_SECONDS = 300;

/**
 * Checks the `X-Taskade-Signature-V2` header of a delivery.
 * Taskade signs `<X-Taskade-Timestamp>.<raw JSON body>`:
 * `sha256=` + hex(HMAC-SHA256(secret, `${timestamp}.${rawBody}`)).
 * The v1 `X-Taskade-Signature` header covers only the body and is not accepted.
 */
export const isValidSignature = (
  secret: string,
  rawBody: Buffer | string,
  timestamp: string | undefined,
  header: string | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean => {
  if (!secret || !header || !timestamp || !/^\d+$/.test(timestamp)) {
    return false;
  }
  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_SIGNATURE_AGE_SECONDS) {
    return false;
  }
  const digest = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(`sha256=${digest}`);
  const headerBuffer = Buffer.from(header);
  return (
    expectedBuffer.length === headerBuffer.length && timingSafeEqual(expectedBuffer, headerBuffer)
  );
};

/**
 * Reads a webhook header from `bundle.rawRequest.headers`. Zapier prefixes
 * custom headers with `Http-` and Camel-Cases them (e.g. `Http-X-Taskade-Signature-V2`).
 */
const readHeader = (
  headers: Record<string, string> | undefined,
  name: string,
): string | undefined => {
  if (!headers) {
    return undefined;
  }
  const lower = name.toLowerCase();
  const prefixed = `http-${lower}`;
  for (const [key, value] of Object.entries(headers)) {
    const normalized = key.toLowerCase();
    if ((normalized === lower || normalized === prefixed) && typeof value === 'string') {
      return value;
    }
  }
  return undefined;
};

/** The ID of a registered webhook is its target URL, URL-encoded in the path. */
const webhookPath = (targetUrl: string): string => `/webhooks/${encodeURIComponent(targetUrl)}`;

const isDuplicateWebhookError = (status: number, data: ApiResponse): boolean =>
  status === 409 || (typeof data.message === 'string' && /already exists/i.test(data.message));

const throwApiError = (z: ZObject, status: number, data: ApiResponse): never => {
  const errorStatus = status >= 400 ? status : 400;
  const fallbackMessage =
    errorStatus === 402
      ? 'Taskade webhooks require a Pro plan or higher.'
      : `Taskade API request failed with HTTP ${status}.`;
  const fallbackCode = errorStatus === 402 ? 'payment_required' : 'http_error';
  throw new z.errors.Error(
    data.message || fallbackMessage,
    String(data.code ?? fallbackCode),
    errorStatus,
  );
};

const deleteWebhook = async (
  z: ZObject,
  bundle: Bundle,
  targetUrl: string,
): Promise<ApiResponse> => {
  const response = await request(z, bundle, {
    method: 'DELETE',
    path: webhookPath(targetUrl),
    version: 'v2',
    skipThrowForStatus: true,
  });
  if (response.status === 404) {
    return { ok: true, deleted: false };
  }
  const data: ApiResponse = (response.json ?? {}) as ApiResponse;
  if (response.status >= 400 || data.ok === false) {
    throwApiError(z, response.status, data);
  }
  return data;
};

interface WebhookSubscribeData {
  hookId?: string | number;
  targetUrl?: string;
  secret?: string;
  webhook?: { id?: string; url?: string };
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value != null && typeof value === 'object' && !Array.isArray(value);

const parseSignedPayload = (z: ZObject, rawBody: string): Record<string, unknown> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new z.errors.Error('Invalid webhook payload.', 'invalid_payload', 400);
  }
  if (!isPlainObject(parsed)) {
    throw new z.errors.Error('Invalid webhook payload.', 'invalid_payload', 400);
  }
  return parsed;
};

/**
 * Factory for instant triggers backed by Taskade's signed public webhook API
 * (`POST /api/v2/webhooks` and `DELETE /api/v2/webhooks/{id}`). One definition
 * per public event; each delivery is verified against `X-Taskade-Signature-V2`
 * when a signing secret was stored at subscribe time.
 *
 * Note: the legacy `task_due` trigger predates this API and stays on its
 * original endpoints until `task.due` carries a project filter and sample data.
 */
interface PublicWebhookTriggerOptions {
  key: string;
  noun: string;
  label: string;
  description: string;
  /** Public webhook event accepted by `POST /api/v2/webhooks`. */
  triggerType: string;
  sample: Record<string, unknown>;
  outputFields: Array<Record<string, unknown>>;
  normalizePayload?: (payload: Record<string, unknown>) => Record<string, unknown>;
}

export const makePublicWebhookTrigger = (options: PublicWebhookTriggerOptions) => {
  const performSubscribe = async (z: ZObject, bundle: Bundle) => {
    const subscribeOnce = () =>
      request(z, bundle, {
        method: 'POST',
        path: '/webhooks',
        version: 'v2',
        body: { targetUrl: bundle.targetUrl, events: [options.triggerType] },
        skipThrowForStatus: true,
      });

    let response = await subscribeOnce();
    let data: ApiResponse = (response.json ?? {}) as ApiResponse;

    if (
      (response.status >= 400 || data.ok === false) &&
      isDuplicateWebhookError(response.status, data) &&
      typeof bundle.targetUrl === 'string' &&
      bundle.targetUrl.length > 0
    ) {
      await deleteWebhook(z, bundle, bundle.targetUrl);
      response = await subscribeOnce();
      data = (response.json ?? {}) as ApiResponse;
    }

    if (response.status >= 400 || data.ok === false) {
      throwApiError(z, response.status, data);
    }

    if (typeof data.secret !== 'string' || data.secret.length === 0) {
      throw new z.errors.Error(
        'Taskade API did not return a webhook signing secret.',
        'missing_secret',
        502,
      );
    }

    // Stored as bundle.subscribeData for unsubscribe and signature verification.
    return { ...data, targetUrl: bundle.targetUrl };
  };

  const performUnsubscribe = async (z: ZObject, bundle: Bundle) => {
    const subscribeData = bundle.subscribeData as WebhookSubscribeData | undefined;
    // Zaps created before the signed webhook API only hold a legacy hookId.
    if (subscribeData?.hookId != null && !subscribeData.secret) {
      const response = await request(z, bundle, {
        method: 'POST',
        path: '/unsubscribeWebhook',
        version: 'v2',
        body: { hookId: subscribeData.hookId },
      });
      return parseOk(z, response.json);
    }

    const targetUrl =
      subscribeData?.targetUrl ?? subscribeData?.webhook?.url ?? bundle.targetUrl;
    if (!targetUrl) {
      throw new z.errors.Error('Missing webhook target URL to unsubscribe.', 'invalid_input', 400);
    }

    return deleteWebhook(z, bundle, targetUrl);
  };

  const perform = async (z: ZObject, bundle: Bundle) => {
    const subscribeData = bundle.subscribeData as WebhookSubscribeData | undefined;
    const secret = subscribeData?.secret;
    let payload: unknown = bundle.cleanedRequest;
    if (typeof secret === 'string' && secret.length > 0) {
      const signature = readHeader(bundle.rawRequest?.headers, 'x-taskade-signature-v2');
      const timestamp = readHeader(bundle.rawRequest?.headers, 'x-taskade-timestamp');
      const rawContent = bundle.rawRequest?.content;
      const hasRawContent = typeof rawContent === 'string';
      const rawBody = hasRawContent ? rawContent : JSON.stringify(bundle.cleanedRequest ?? {});
      if (!isValidSignature(secret, rawBody, timestamp, signature)) {
        throw new z.errors.Error('Invalid webhook signature.', 'invalid_signature', 401);
      }
      if (hasRawContent) {
        payload = parseSignedPayload(z, rawBody);
      }
    }
    const normalized =
      options.normalizePayload && isPlainObject(payload)
        ? options.normalizePayload(payload)
        : payload;
    return [normalized];
  };

  // No public list endpoint exists for historical events; return the
  // documented sample so users can set up their Zap before the first delivery.
  const performList = async () => [options.sample];

  return {
    key: options.key,
    noun: options.noun,
    display: {
      label: options.label,
      description: options.description,
      hidden: false,
    },
    operation: {
      type: 'hook',
      perform,
      performSubscribe,
      performUnsubscribe,
      performList,
      sample: options.sample,
      outputFields: options.outputFields,
    },
  };
};

// ---- packet shapes below mirror the server's typed Zapier packets ----

export const NewComment = makePublicWebhookTrigger({
  key: 'new_comment',
  noun: 'Comment',
  label: 'New Comment',
  description: 'Triggers when someone adds a comment to a task in a Taskade project. Requires a Taskade Pro plan or higher.',
  triggerType: 'comment.created',
  sample: {
    projectName: 'Customer Projects',
    projectId: 'A1b2C3d4E5f6G7h8',
    nodeId: '099630d4-267e-4b22-894b-08b69f3a4d79',
    nodeText: 'Follow up with the client',
    commenterDisplayName: 'Jane Doe',
    commenterHandle: 'janedoe',
    commentBody: 'Done. I sent the proposal.',
    commentBodyType: 'text/markdown',
    assignees: [],
    mentionedHandles: [],
  },
  outputFields: [
    { key: 'projectName' },
    { key: 'projectId' },
    { key: 'nodeId', label: 'Task ID' },
    { key: 'nodeText', label: 'Task Text' },
    { key: 'commenterDisplayName' },
    { key: 'commenterHandle' },
    { key: 'commentBody' },
    { key: 'commentBodyType' },
  ],
});

const normalizeTaskAssignedPayload = (
  payload: Record<string, unknown>,
): Record<string, unknown> => {
  // Only map when the legacy nodes field is absent.
  if (payload.nodes != null || !Array.isArray(payload.assignedNodes)) {
    return payload;
  }
  const { assignedNodes, ...rest } = payload;
  return { ...rest, nodes: assignedNodes };
};

export const TaskAssigned = makePublicWebhookTrigger({
  key: 'task_assigned',
  noun: 'Task Assignment',
  label: 'Task Assigned',
  description: 'Triggers when someone assigns a task in a Taskade project. Requires a Taskade Pro plan or higher.',
  triggerType: 'task.assigned',
  normalizePayload: normalizeTaskAssignedPayload,
  sample: {
    projectName: 'Customer Projects',
    projectId: 'A1b2C3d4E5f6G7h8',
    assignerName: 'Jane Doe',
    nodes: [
      {
        nodeId: '099630d4-267e-4b22-894b-08b69f3a4d79',
        nodeText: 'Prepare the quote',
        isCompleted: false,
        assignees: ['johnsmith'],
      },
    ],
  },
  outputFields: [
    { key: 'projectName' },
    { key: 'projectId' },
    { key: 'assignerName' },
    { key: 'nodes[]nodeId', label: 'Task ID' },
    { key: 'nodes[]nodeText', label: 'Task Text' },
    { key: 'nodes[]isCompleted', type: 'boolean' },
  ],
});

export const NewProject = makePublicWebhookTrigger({
  key: 'new_project',
  noun: 'Project',
  label: 'New Project',
  description: 'Triggers when someone creates a Taskade project. Requires a Taskade Pro plan or higher.',
  triggerType: 'project.created',
  sample: {
    spaceName: 'Acme Workspace',
    spaceId: '1UsRFaZu9XgyTFej',
    projectName: 'Q3 Launch Plan',
    projectId: 'A1b2C3d4E5f6G7h8',
    creatorName: 'Jane Doe',
  },
  outputFields: [
    { key: 'spaceName' },
    { key: 'spaceId' },
    { key: 'projectName' },
    { key: 'projectId' },
    { key: 'creatorName' },
  ],
});

export const ProjectAssigned = makePublicWebhookTrigger({
  key: 'project_assigned',
  noun: 'Project Assignment',
  label: 'Project Assigned',
  description: 'Triggers when someone assigns a Taskade project to a member. Requires a Taskade Pro plan or higher.',
  triggerType: 'project.assigned',
  sample: {
    spaceName: 'Acme Workspace',
    spaceId: '1UsRFaZu9XgyTFej',
    projectName: 'Q3 Launch Plan',
    projectId: 'A1b2C3d4E5f6G7h8',
    assignerName: 'Jane Doe',
    assigneeName: 'John Smith',
    assigneeId: 12345,
  },
  outputFields: [
    { key: 'spaceName' },
    { key: 'projectName' },
    { key: 'projectId' },
    { key: 'assignerName' },
    { key: 'assigneeName' },
  ],
});

export const ProjectJoined = makePublicWebhookTrigger({
  key: 'project_joined',
  noun: 'Project Member',
  label: 'Member Joined Project',
  description: 'Triggers when someone joins a Taskade project. Requires a Taskade Pro plan or higher.',
  triggerType: 'project.joined',
  sample: {
    spaceId: '1UsRFaZu9XgyTFej',
    projectName: 'Q3 Launch Plan',
    projectId: 'A1b2C3d4E5f6G7h8',
    joinerName: 'John Smith',
    joinerUserId: 12345,
  },
  outputFields: [
    { key: 'projectName' },
    { key: 'projectId' },
    { key: 'joinerName' },
  ],
});
