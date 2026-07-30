/**
 * Shared test helpers for API resource tests.
 *
 * Provides:
 *   - `mockResponse(status, opts?)` — minimal `Response`-like object.
 *   - `mockAuth(token?)` — fake `AuthProvider` returning a fixed token.
 *   - `makeFetchMock(responses)` — mock `fetchFn` that routes by URL substring.
 *   - `makeTestFetchClient(fetchFn, token?)` — `AuthenticatedFetchClient` with
 *     instant sleeps for fast retry tests.
 */

import { vi } from 'vitest';
import type { AuthProvider } from '../auth/auth-provider';
import { AuthenticatedFetchClient } from '../utils/fetch-client';

export function mockResponse(
  status: number,
  options: { statusText?: string; body?: string } = {}
): Response {
  const headers = new Headers();
  return {
    status,
    statusText: options.statusText ?? '',
    ok: status >= 200 && status < 300,
    headers,
    text: () => Promise.resolve(options.body ?? ''),
    json: () => Promise.resolve(options.body ? JSON.parse(options.body) : null),
  } as unknown as Response;
}

export function mockAuth(token = 'test-token'): AuthProvider {
  return { getAccessToken: vi.fn().mockResolvedValue(token) };
}

/**
 * Build a mock `fetch` function that returns different `Response` objects
 * based on which path matches the URL. The first matching entry wins.
 *
 * Path matching is exact-match on the URL pathname (with query string
 * stripped and origin removed). This avoids ambiguous matches where
 * `/lists/L1` would otherwise match `/lists/L1/tasks/...`.
 *
 * Method filtering (when provided) requires an exact match on the request
 * method (case-sensitive).
 */
export function makeFetchMock(
  routes: Array<{ match: string; status: number; body?: unknown; method?: string }>
): ReturnType<typeof vi.fn> {
  const fn = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    let path = url;
    try {
      path = new URL(url, 'http://x').pathname;
    } catch {
      path = url.split('?')[0] ?? url;
    }
    for (const route of routes) {
      let target = route.match;
      try {
        target = new URL(target, 'http://x').pathname;
      } catch {
        target = target.split('?')[0] ?? target;
      }
      if (path !== target) continue;
      if (route.method && init?.method !== route.method) continue;
      return mockResponse(route.status, { body: route.body !== undefined ? JSON.stringify(route.body) : '' });
    }
    return mockResponse(404, { body: '{"error":"no route matched"}' });
  });
  return fn;
}

/**
 * Build an `AuthenticatedFetchClient` with a mock fetch function and a fixed
 * auth token. Sleep is overridden to resolve immediately so retries are
 * instant in tests.
 */
export function makeTestFetchClient(
  fetchFn: ReturnType<typeof vi.fn>,
  token = 'test-token'
): AuthenticatedFetchClient {
  return new AuthenticatedFetchClient({
    auth: mockAuth(token),
    fetchFn: fetchFn as unknown as typeof globalThis.fetch,
    sleepFn: async () => undefined, // instant retries
  });
}
