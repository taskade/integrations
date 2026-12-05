export const DEFAULT_BASE_URL = 'https://www.taskade.com/api/v2';

const DEFAULT_TIMEOUT_MS = 120_000;

export interface TaskadeClientOptions {
  /**
   * A Taskade personal access token or OAuth 2.0 access token.
   * Defaults to the `TASKADE_API_KEY` environment variable.
   */
  apiKey?: string;
  /** Defaults to `https://www.taskade.com/api/v2`. */
  baseUrl?: string;
  /** Time limit for one request, in milliseconds. Defaults to 120000. */
  timeoutMs?: number;
  /** A custom `fetch`, for example for tests or a proxy. Defaults to `globalThis.fetch`. */
  fetch?: typeof globalThis.fetch;
}

/** An error reply from the Taskade API. The message never contains the API key. */
export class TaskadeApiError extends Error {
  readonly operation: string;
  readonly status: number;
  readonly code: string;

  constructor(operation: string, status: number, code: string, message: string) {
    super(`Taskade API ${operation} failed with HTTP ${status} ${code}: ${message}`);
    this.name = 'TaskadeApiError';
    this.operation = operation;
    this.status = status;
    this.code = code;
  }
}

export interface TaskadeClient {
  /** Sends `POST <baseUrl>/<operation>` with a JSON body, and returns the JSON reply when it is `ok`. */
  call<T>(operation: string, body: Record<string, unknown>): Promise<T>;
}

// A line break or another control character in a header value makes fetch throw an error
// whose message holds the whole header, and so the key.
// eslint-disable-next-line no-control-regex -- the pattern looks for control characters on purpose
const CONTROL_CHARACTER = /[\x00-\x1f\x7f]/;

function readApiKey(options: TaskadeClientOptions): string {
  const apiKey = (options.apiKey ?? process.env.TASKADE_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error(
      'Taskade API key is required. Pass { apiKey } or set the TASKADE_API_KEY environment variable. ' +
        'Create a personal access token at https://www.taskade.com/settings/api.',
    );
  }
  if (CONTROL_CHARACTER.test(apiKey)) {
    throw new Error(
      'Taskade API key contains a line break or another control character. ' +
        'Copy the token again from https://www.taskade.com/settings/api.',
    );
  }
  return apiKey;
}

/**
 * Makes a fetch failure safe to show to an agent. The original error can hold the URL, the
 * headers or the request, so only its class name goes into the new error, and no cause.
 */
function requestFailed(operation: string, error: unknown, timeoutMs: number): Error {
  const name = error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'Error';
  const detail = name === 'TimeoutError' ? `No reply came within ${timeoutMs} ms.` : 'No reply came from the API.';
  return new Error(`Taskade API ${operation} request failed (${name}). ${detail}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createTaskadeClient(options: TaskadeClientOptions = {}): TaskadeClient {
  let baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  while (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  // Read the key on the first call, so that creating the tools does not need it.
  let apiKey: string | undefined;

  return {
    async call<T>(operation: string, body: Record<string, unknown>): Promise<T> {
      apiKey ??= readApiKey(options);

      let response: Response;
      try {
        response = await fetchImpl(`${baseUrl}/${operation}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        throw requestFailed(operation, error, timeoutMs);
      }

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        data = undefined;
      }

      if (!response.ok || !isRecord(data) || data.ok !== true) {
        const error = isRecord(data) ? data : {};
        const code = typeof error.code === 'string' ? error.code : 'ERROR';
        let message = typeof error.message === 'string' ? error.message : 'no message';
        const retryAfter = response.headers.get('retry-after');
        if (response.status === 429 && retryAfter) {
          message += ` Retry after ${retryAfter} seconds.`;
        }
        throw new TaskadeApiError(operation, response.status, code, message);
      }

      return data as T;
    },
  };
}
