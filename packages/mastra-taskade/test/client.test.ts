import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTaskadeClient, TaskadeApiError } from '../src/index.js';
import { API_KEY, mockFetch } from './helpers.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('createTaskadeClient', () => {
  it('sends a JSON POST to the operation with the bearer token', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [] } });
    const client = createTaskadeClient({ apiKey: API_KEY, fetch });

    await expect(client.call('listSpaces', {})).resolves.toEqual({ ok: true, items: [] });

    expect(calls[0]?.url).toBe('https://www.taskade.com/api/v2/listSpaces');
    expect(calls[0]?.headers.get('authorization')).toBe(`Bearer ${API_KEY}`);
    expect(calls[0]?.headers.get('content-type')).toBe('application/json');
  });

  it('reads TASKADE_API_KEY when no apiKey is given', async () => {
    vi.stubEnv('TASKADE_API_KEY', 'tskdp_from_env');
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [] } });

    await createTaskadeClient({ fetch }).call('listSpaces', {});

    expect(calls[0]?.headers.get('authorization')).toBe('Bearer tskdp_from_env');
  });

  it('uses a custom base URL without a trailing slash', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [] } });

    await createTaskadeClient({ apiKey: API_KEY, baseUrl: 'https://example.com/api/v2/', fetch }).call('listSpaces', {});

    expect(calls[0]?.url).toBe('https://example.com/api/v2/listSpaces');
  });

  it('throws a clear error without a key, and only when a call is made', async () => {
    vi.stubEnv('TASKADE_API_KEY', '');
    const { fetch } = mockFetch();
    const client = createTaskadeClient({ fetch });

    await expect(client.call('listSpaces', {})).rejects.toThrow(/TASKADE_API_KEY/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('trims spaces and line breaks around the key', async () => {
    const { fetch, calls } = mockFetch({ body: { ok: true, items: [] } });

    await createTaskadeClient({ apiKey: `  ${API_KEY} \n`, fetch }).call('listSpaces', {});

    expect(calls[0]?.headers.get('authorization')).toBe(`Bearer ${API_KEY}`);
  });

  it('refuses a key with a control character inside, and the error does not contain the key', async () => {
    const secret = 'tskdp_secret_part';
    // The real fetch, so that a regression shows the error that Node itself throws.
    const client = createTaskadeClient({ apiKey: `${secret}\nrest`, baseUrl: 'http://127.0.0.1:9' });

    const error = await client.call('listSpaces', {}).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/control character/);
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain(secret);
    expect(String((error as Error).cause ?? '')).not.toContain(secret);
  });

  it('replaces a fetch failure with a message that holds no key, URL or original text', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError(`connect failed for https://www.taskade.com/api/v2/listSpaces?x=1 with Bearer ${API_KEY}`);
    }) as unknown as typeof globalThis.fetch;

    const error = await createTaskadeClient({ apiKey: API_KEY, fetch })
      .call('listSpaces', {})
      .catch((e: unknown) => e);

    expect((error as Error).message).toBe('Taskade API listSpaces request failed (TypeError). No reply came from the API.');
    expect((error as Error).cause).toBeUndefined();
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain(API_KEY);
  });

  it('names a timeout in the fetch failure message', async () => {
    const fetch = vi.fn(async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    }) as unknown as typeof globalThis.fetch;

    await expect(
      createTaskadeClient({ apiKey: API_KEY, fetch, timeoutMs: 5 }).call('listSpaces', {}),
    ).rejects.toThrow('Taskade API listSpaces request failed (TimeoutError). No reply came within 5 ms.');
  });

  it('turns an error reply into a TaskadeApiError with the API code and message', async () => {
    const { fetch } = mockFetch({
      status: 404,
      body: { ok: false, code: 'NOT_FOUND', message: 'Project not found' },
    });

    const error = await createTaskadeClient({ apiKey: API_KEY, fetch })
      .call('exportProject', { projectId: 'p1' })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TaskadeApiError);
    expect(error).toMatchObject({ operation: 'exportProject', status: 404, code: 'NOT_FOUND' });
    expect((error as Error).message).toBe('Taskade API exportProject failed with HTTP 404 NOT_FOUND: Project not found');
    expect((error as Error).message).not.toContain(API_KEY);
  });

  it('adds the Retry-After seconds to a rate limit error', async () => {
    const { fetch } = mockFetch({
      status: 429,
      body: { ok: false, code: 'TOO_MANY_REQUESTS', message: 'Rate limit exceeded.' },
      headers: { 'Retry-After': '12' },
    });

    await expect(createTaskadeClient({ apiKey: API_KEY, fetch }).call('listSpaces', {})).rejects.toThrow(
      'HTTP 429 TOO_MANY_REQUESTS: Rate limit exceeded. Retry after 12 seconds.',
    );
  });

  it('treats a 200 reply with ok false as an error', async () => {
    const { fetch } = mockFetch({ body: { ok: false, code: 'BAD_REQUEST', message: 'spaceId is required' } });

    await expect(createTaskadeClient({ apiKey: API_KEY, fetch }).call('listProjects', {})).rejects.toThrow(
      'HTTP 200 BAD_REQUEST: spaceId is required',
    );
  });
});
