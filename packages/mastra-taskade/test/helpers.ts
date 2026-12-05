import { vi } from 'vitest';

export const API_KEY = 'tskdp_test_token';

export interface RecordedCall {
  url: string;
  body: Record<string, unknown>;
  headers: Headers;
}

/** A fetch mock that answers each call with the next reply, and records each request. */
export function mockFetch(...replies: Array<{ status?: number; body: unknown; headers?: Record<string, string> }>) {
  const calls: RecordedCall[] = [];
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      headers: new Headers(init?.headers),
    });
    const reply = replies.shift();
    if (reply === undefined) throw new Error('No mocked reply left');
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json', ...reply.headers },
    });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}
