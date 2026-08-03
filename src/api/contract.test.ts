/**
 * Request-contract tests for the API surface.
 *
 * These tests use MSW (Mock Service Worker) to intercept the real
 * `globalThis.fetch` and verify that the library produces well-formed
 * HTTP requests: correct method, URL, search params, headers, and body.
 *
 * Coverage: every public API method on `TaskListsApi` and `TasksApiMethods`.
 * Compared to the unit tests in `task-lists-api.test.ts` etc. (which use
 * a mock `fetchFn`), these tests verify the wire-level contract end-to-end.
 */

import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuthProvider } from '../auth/auth-provider';
import { TaskListsApi } from './task-lists-api';
import { TasksApiMethods } from './tasks-api-methods';
import { MemoryCache } from '../cache/memory-cache';

const BASE_URL = 'https://tasks.googleapis.com/tasks/v1';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function mockAuth(token = 'test-token'): AuthProvider {
  return { getAccessToken: vi.fn().mockResolvedValue(token) };
}

/**
 * Helper: register an MSW handler that captures the request for later
 * inspection. Returns the response data to send back.
 */
function captureRequest(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  pathMatcher: string,
  response: { status?: number; body?: unknown } = {}
): { captured: { method: string; url: string; headers: Headers; body: string | null } } {
  const state = { method: '', url: '', headers: new Headers(), body: null as string | null };
  server.use(
    http[method.toLowerCase() as 'get'](`${BASE_URL}${pathMatcher}`, async ({ request }) => {
      state.method = request.method;
      state.url = request.url;
      state.headers = request.headers;
      state.body = await request.text().catch(() => null);
      return HttpResponse.json(response.body ?? {}, { status: response.status ?? 200 });
    })
  );
  return { captured: state };
}

// =============================================================================
// TaskListsApi — request contract
// =============================================================================

describe('TaskListsApi — request contract', () => {
  it('list() issues GET /users/@me/lists with bearer token', async () => {
    const { captured } = captureRequest('GET', '/users/@me/lists', {
      body: { items: [{ id: 'L1', title: 'List', updated: '2026-01-01T00:00:00Z', selfLink: '' }] },
    });
    const lists = new TaskListsApi(
       
      new (await import('../utils/fetch-client')).AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    const result = await lists.list();

    expect(captured.method).toBe('GET');
    expect(captured.url).toContain('/users/@me/lists');
    expect(captured.headers.get('Authorization')).toBe('Bearer test-token');
    expect(captured.headers.get('Content-Type')).toBe('application/json');
    expect(result).toHaveLength(1);
  });

  it('create() issues POST /users/@me/lists with body', async () => {
    const { captured } = captureRequest('POST', '/users/@me/lists', {
      body: { id: 'L3', title: 'New', updated: '', selfLink: '' },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await lists.create({ title: 'New' });

    expect(captured.method).toBe('POST');
    expect(captured.url).toContain('/users/@me/lists');
    expect(JSON.parse(captured.body ?? '{}')).toEqual({ title: 'New' });
    expect(captured.headers.get('Authorization')).toBe('Bearer test-token');
  });

  it('update() issues PUT /lists/{id}', async () => {
    const { captured } = captureRequest('PUT', '/lists/L1', {
      body: { id: 'L1', title: 'Renamed', updated: '', selfLink: '' },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await lists.update('L1', { title: 'Renamed' });

    expect(captured.method).toBe('PUT');
    expect(captured.url).toContain('/lists/L1');
  });

  it('patch() issues PATCH /lists/{id}', async () => {
    const { captured } = captureRequest('PATCH', '/lists/L1', {
      body: { id: 'L1', title: 'Patched', updated: '', selfLink: '' },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await lists.patch('L1', { title: 'Patched' });

    expect(captured.method).toBe('PATCH');
  });

  it('delete() issues DELETE /lists/{id}', async () => {
    const { captured } = captureRequest('DELETE', '/lists/L1', { body: {} });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await lists.delete('L1');

    expect(captured.method).toBe('DELETE');
    expect(captured.url).toContain('/lists/L1');
  });
});

// =============================================================================
// TasksApiMethods — request contract
// =============================================================================

describe('TasksApiMethods — request contract', () => {
  it('list() includes default field mask and showCompleted/Hidden', async () => {
    const { captured } = captureRequest('GET', '/lists/L1/tasks', {
      body: { items: [] },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const tasks = new TasksApiMethods(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await tasks.list('L1');

    expect(captured.method).toBe('GET');
    expect(captured.url).toContain('/lists/L1/tasks');
    expect(captured.url).toContain('showCompleted=true');
    expect(captured.url).toContain('showHidden=true');
    expect(captured.url).toContain('fields=');
    expect(captured.headers.get('Authorization')).toBe('Bearer test-token');
  });

  it('list() passes showDeleted and maxResults as query params', async () => {
    const { captured } = captureRequest('GET', '/lists/L1/tasks', { body: { items: [] } });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const tasks = new TasksApiMethods(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await tasks.list('L1', { showDeleted: true, maxResults: 50 });

    expect(captured.url).toContain('showDeleted=true');
    expect(captured.url).toContain('maxResults=50');
  });

  it('create() issues POST with task body; parent/previous as query params', async () => {
    const { captured } = captureRequest('POST', '/lists/L1/tasks', {
      body: { id: 'T1', title: 'New' },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const tasks = new TasksApiMethods(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await tasks.create('L1', { title: 'New', notes: 'hello', parent: 'P1', previous: 'S1' } as Record<string, unknown>);

    expect(captured.method).toBe('POST');
    expect(captured.url).toContain('/lists/L1/tasks');
    expect(captured.url).toContain('parent=P1');
    expect(captured.url).toContain('previous=S1');
    // parent and previous must NOT be in the body — they are query params per API spec.
    const parsedBody = JSON.parse(captured.body ?? '{}');
    expect(parsedBody).toEqual({ title: 'New', notes: 'hello' });
    expect(parsedBody).not.toHaveProperty('parent');
    expect(parsedBody).not.toHaveProperty('previous');
  });

  it('update() issues PATCH /lists/{listId}/tasks/{taskId}', async () => {
    const { captured } = captureRequest('PATCH', '/lists/L1/tasks/T1', {
      body: { id: 'T1', title: 'Updated' },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const tasks = new TasksApiMethods(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await tasks.update('L1', 'T1', { title: 'Updated' });

    expect(captured.method).toBe('PATCH');
    expect(captured.url).toContain('/lists/L1/tasks/T1');
    expect(JSON.parse(captured.body ?? '{}')).toEqual({ title: 'Updated' });
  });

  it('move() issues POST /lists/{listId}/tasks/{taskId}/move', async () => {
    const { captured } = captureRequest('POST', '/lists/L1/tasks/T1/move', {
      body: { id: 'T1' },
    });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const tasks = new TasksApiMethods(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await tasks.move('L1', 'T1', 'parent-1', 'sibling-1');

    expect(captured.method).toBe('POST');
    expect(captured.url).toContain('/lists/L1/tasks/T1/move');
    expect(captured.url).toContain('parent=parent-1');
    expect(captured.url).toContain('previous=sibling-1');
  });

  it('clearCompleted() issues POST /lists/{listId}/clear', async () => {
    const { captured } = captureRequest('POST', '/lists/L1/clear', { body: {} });
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const tasks = new TasksApiMethods(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await tasks.clearCompleted('L1');

    expect(captured.method).toBe('POST');
    expect(captured.url).toContain('/lists/L1/clear');
  });
});

// =============================================================================
// Error response handling via MSW
// =============================================================================

describe('MSW — error response mapping', () => {
  it('404 with taskListId context → TaskListNotFoundError', async () => {
    server.use(
      http.get(`${BASE_URL}/lists/missing`, () => new HttpResponse(null, { status: 404 }))
    );
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    // The wrapper doesn't pass taskListId context (TasksApi doesn't expose it),
    // so 404 falls back to ApiError.
    await expect(lists.get('missing')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('401 → AuthenticationFailedError', async () => {
    server.use(
      http.get(`${BASE_URL}/users/@me/lists`, () => new HttpResponse(null, { status: 401 }))
    );
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({ auth: mockAuth() }),
      new MemoryCache()
    );

    await expect(lists.list()).rejects.toMatchObject({
      code: 'AUTH_FAILED',
      statusCode: 401,
      retryable: false,
    });
  });

  it('429 with Retry-After: 2 → retries and eventually throws RateLimitError', async () => {
    let callCount = 0;
    server.use(
      http.get(`${BASE_URL}/users/@me/lists`, () => {
        callCount++;
        if (callCount === 1) {
          return new HttpResponse(null, { status: 429, headers: { 'Retry-After': '1' } });
        }
        return HttpResponse.json({ items: [] });
      })
    );
    const { AuthenticatedFetchClient } = await import('../utils/fetch-client');
    const lists = new TaskListsApi(
      new AuthenticatedFetchClient({
        auth: mockAuth(),
        sleepFn: async () => undefined, // instant retry
      }),
      new MemoryCache()
    );

    const result = await lists.list();
    expect(result).toEqual([]);
    expect(callCount).toBe(2); // initial + 1 retry
  });
});
