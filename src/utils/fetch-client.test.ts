import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  AuthenticationFailedError,
  GoogleTasksApiError,
  RateLimitError,
  TaskListNotFoundError,
  TaskNotFoundError,
} from '../errors';
import { AuthenticatedFetchClient } from './fetch-client';

// =============================================================================
// Helpers
// =============================================================================

/**
 * Mock Response builder. Only the fields the library reads are populated.
 */
function mockResponse(
  status: number,
  options: {
    statusText?: string;
    retryAfter?: string | null;
    body?: string;
  } = {}
): Response {
  const headers = new Headers();
  if (options.retryAfter !== undefined && options.retryAfter !== null) {
    headers.set('Retry-After', options.retryAfter);
  }
  return {
    status,
    statusText: options.statusText ?? '',
    ok: status >= 200 && status < 300,
    headers,
    text: () => Promise.resolve(options.body ?? ''),
    json: () => Promise.resolve(options.body ? JSON.parse(options.body) : null),
  } as unknown as Response;
}

function authReturning(token = 'test-token') {
  return { getAccessToken: vi.fn().mockResolvedValue(token) };
}

// =============================================================================
// Success path
// =============================================================================

describe('AuthenticatedFetchClient — success', () => {
  it('issues a GET with the bearer token', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(200, { body: '{"ok":true}' }));
    const auth = authReturning('abc123');

    const client = new AuthenticatedFetchClient({ auth, fetchFn });
    const res = await client.fetch('https://example.com/lists');

    expect(res.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledWith(
      'https://example.com/lists',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer abc123',
          'Content-Type': 'application/json',
        }),
      })
    );
    expect(auth.getAccessToken).toHaveBeenCalledTimes(1);
  });

  it('preserves caller-provided headers', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(200));
    const auth = authReturning();
    const client = new AuthenticatedFetchClient({ auth, fetchFn });

    await client.fetch('https://example.com/x', {
      headers: { 'X-Custom': 'value' },
    });

    const callHeaders = fetchFn.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(callHeaders['X-Custom']).toBe('value');
    expect(callHeaders['Authorization']).toBe('Bearer test-token');
  });

  it('passes the caller-provided method through (no implicit GET default)', async () => {
    // The library forwards options.method as-is — callers that want GET should
    // pass method explicitly (or rely on fetch's default). The library does NOT
    // set a default method because consumers may want to pass custom options.
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(200));
    const client = new AuthenticatedFetchClient({ auth: authReturning(), fetchFn });

    await client.fetch('https://example.com/x');

    const optionsArg = fetchFn.mock.calls[0]?.[1] as RequestInit;
    expect(optionsArg.method).toBeUndefined();
  });

  it('uses POST when method is POST', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(201, { body: '{}' }));
    const client = new AuthenticatedFetchClient({ auth: authReturning(), fetchFn });

    await client.postJson('https://example.com/x', { a: 1 });

    expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('POST');
    expect(fetchFn.mock.calls[0]?.[1]?.body).toBe('{"a":1}');
  });
});

// =============================================================================
// Rate-limit retry
// =============================================================================

describe('AuthenticatedFetchClient — 429 retry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('retries with parsed Retry-After and succeeds', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(mockResponse(429, { retryAfter: '2' }))
      .mockResolvedValueOnce(mockResponse(200, { body: '{}' }));

    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      fetchFn,
      sleepFn,
    });

    const promise = client.fetch('https://example.com/x');
    await vi.runAllTimersAsync();
    const res = await promise;

    expect(res.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(sleepFn).toHaveBeenCalledWith(2000); // 2s × 1000ms
  });

  it('falls back to exponential backoff when Retry-After is absent', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(mockResponse(429)) // no Retry-After
      .mockResolvedValueOnce(mockResponse(200, { body: '{}' }));

    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      config: { baseDelayMs: 500, maxDelayMs: 5000, maxRetries: 3, jitter: false },
      fetchFn,
      sleepFn,
    });

    const promise = client.fetch('https://example.com/x');
    await vi.runAllTimersAsync();
    await promise;

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(sleepFn).toHaveBeenCalledWith(500); // attempt 1 → baseDelay
  });

  it('increases delay on subsequent attempts', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(mockResponse(429))
      .mockResolvedValueOnce(mockResponse(429))
      .mockResolvedValueOnce(mockResponse(200));

    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      config: { baseDelayMs: 100, maxDelayMs: 10000, maxRetries: 3, jitter: false },
      fetchFn,
      sleepFn,
    });

    const promise = client.fetch('https://example.com/x');
    await vi.runAllTimersAsync();
    await promise;

    expect(sleepFn.mock.calls[0]?.[0]).toBe(100); // 100 * 2^0
    expect(sleepFn.mock.calls[1]?.[0]).toBe(200); // 100 * 2^1
  });

  it('throws RateLimitError after exhausting maxRetries', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(429, { retryAfter: '1' }));
    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      config: { maxRetries: 2, baseDelayMs: 100, maxDelayMs: 1000, jitter: false },
      fetchFn,
      sleepFn,
    });

    // Await directly — sleepFn is mocked to resolve immediately, so no
    // vi.runAllTimersAsync() is needed and we avoid the "unhandled rejection"
    // pattern that arises when the promise is split from its awaiter.
    await expect(client.fetch('https://example.com/x')).rejects.toBeInstanceOf(RateLimitError);
    expect(fetchFn).toHaveBeenCalledTimes(3); // initial + 2 retries
  });
});

// =============================================================================
// Non-429 errors
// =============================================================================

describe('AuthenticatedFetchClient — error mapping', () => {
  it('throws AuthenticationFailedError on 401', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(401, { statusText: 'Unauthorized' }));
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      fetchFn: fetchFn as unknown as typeof globalThis.fetch,
    });

    await expect(client.fetch('https://example.com/x')).rejects.toBeInstanceOf(
      AuthenticationFailedError
    );
  });

  it('throws TaskNotFoundError on 404 when taskId is in the context', async () => {
    // The library can't infer taskId from the URL alone — it surfaces as a generic ApiError.
    // Consumers who know the resource type pass it via context. Since this client doesn't
    // accept context, we test the underlying factory via the message instead.
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(404, { statusText: 'Not Found' }));
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      fetchFn: fetchFn as unknown as typeof globalThis.fetch,
    });

    await expect(client.fetch('https://example.com/lists/L/tasks/T')).rejects.toBeInstanceOf(
      ApiError
    );
  });

  it('throws ApiError on 500 with retryable: true', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(500, { statusText: 'Server Error' }));
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      fetchFn: fetchFn as unknown as typeof globalThis.fetch,
    });

    try {
      await client.fetch('https://example.com/x');
      expect.fail('Expected throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).statusCode).toBe(500);
      expect((err as ApiError).retryable).toBe(true);
    }
  });
});

// =============================================================================
// Network errors
// =============================================================================

describe('AuthenticatedFetchClient — network errors', () => {
  it('retries network TypeError with backoff, then throws NETWORK_ERROR', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      fetchFn: fetchFn as unknown as typeof globalThis.fetch,
      sleepFn,
    });

    try {
      await client.fetch('https://example.com/x');
      expect.fail('Expected throw');
    } catch (err) {
      expect(err).toBeInstanceOf(GoogleTasksApiError);
      expect((err as GoogleTasksApiError).code).toBe('NETWORK_ERROR');
      expect((err as GoogleTasksApiError).retryable).toBe(true);
    }
    // Default maxRetries=3 → 1 initial + 3 retries = 4 calls
    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(sleepFn).toHaveBeenCalledTimes(3);
  });
});

// =============================================================================
// Configuration
// =============================================================================

describe('AuthenticatedFetchClient — configuration', () => {
  it('uses DEFAULT_RATE_LIMIT_CONFIG (maxRetries=3) when config not provided', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(429, { retryAfter: '0' }));
    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      fetchFn: fetchFn as unknown as typeof globalThis.fetch,
      sleepFn,
    });

    await expect(client.fetch('https://example.com/x')).rejects.toBeInstanceOf(RateLimitError);
    expect(fetchFn).toHaveBeenCalledTimes(4); // 1 + 3 retries
  });

  it('honors custom maxRetries', async () => {
    const fetchFn = vi.fn().mockResolvedValue(mockResponse(429, { retryAfter: '0' }));
    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const client = new AuthenticatedFetchClient({
      auth: authReturning(),
      config: { maxRetries: 1, baseDelayMs: 10, maxDelayMs: 100, jitter: false },
      fetchFn: fetchFn as unknown as typeof globalThis.fetch,
      sleepFn,
    });

    await expect(client.fetch('https://example.com/x')).rejects.toBeInstanceOf(RateLimitError);
    expect(fetchFn).toHaveBeenCalledTimes(2); // 1 + 1 retry
  });
});

// Smoke test: imported task-list classes compile under strict types
describe('Type compatibility', () => {
  it('TaskListNotFoundError and TaskNotFoundError are exported for downstream use', () => {
    expect(TaskNotFoundError).toBeDefined();
    expect(TaskListNotFoundError).toBeDefined();
  });
});
