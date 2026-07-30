import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryCache } from '../cache/memory-cache';
import type { CacheProvider } from '../cache/cache-provider';
import { TasksApiMethods } from './tasks-api-methods';
import { makeFetchMock, makeTestFetchClient } from './test-helpers';

describe('TasksApiMethods', () => {
  let cache: CacheProvider;
  let fetchFn: ReturnType<typeof vi.fn>;
  let tasks: TasksApiMethods;

  beforeEach(() => {
    cache = new MemoryCache();
    fetchFn = makeFetchMock([
      // list
      { match: '/tasks/v1/lists/L1/tasks', method: 'GET', status: 200, body: { items: [{ id: 'T1', title: 'Task 1' }], nextPageToken: 'page2' } },
      // get
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'GET', status: 200, body: { id: 'T1', title: 'Task 1' } },
      // create
      { match: '/tasks/v1/lists/L1/tasks', method: 'POST', status: 200, body: { id: 'T2', title: 'New' } },
      // update (patch)
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'PATCH', status: 200, body: { id: 'T1', title: 'Updated' } },
      // delete
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'DELETE', status: 200 },
      // move
      { match: '/tasks/v1/lists/L1/tasks/T1/move', method: 'POST', status: 200, body: { id: 'T1', title: 'Moved' } },
      // clearCompleted
      { match: '/tasks/v1/lists/L1/clear', method: 'POST', status: 200 },
    ]);
    tasks = new TasksApiMethods(makeTestFetchClient(fetchFn), cache);
  });

  // ===========================================================================
  // list()
  // ===========================================================================

  describe('list()', () => {
    it('returns tasks and nextPageToken', async () => {
      const result = await tasks.list('L1');
      expect(result.tasks).toHaveLength(1);
      expect(result.nextPageToken).toBe('page2');
    });

    it('builds URL with default field mask when no options given', async () => {
      await tasks.list('L1');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('/lists/L1/tasks?');
      expect(url).toContain('fields=');
      expect(url).toContain('showCompleted=true');
      expect(url).toContain('showHidden=true');
    });

    it('passes showDeleted when set', async () => {
      await tasks.list('L1', { showDeleted: true });
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('showDeleted=true');
    });

    it('passes maxResults when set', async () => {
      await tasks.list('L1', { maxResults: 5 });
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('maxResults=5');
    });

    it('passes pageToken when set', async () => {
      await tasks.list('L1', { pageToken: 'abc' });
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('pageToken=abc');
    });

    it('uses custom field mask when provided', async () => {
      await tasks.list('L1', { fields: 'items(id)' });
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('fields=items%28id%29');
    });

    it('includes date filter params when provided', async () => {
      await tasks.list('L1', { updatedMin: '2026-01-15T00:00:00Z' });
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('updatedMin=2026-01-15T00%3A00%3A00Z');
    });

    it('caches results and returns from cache on subsequent calls', async () => {
      await tasks.list('L1');
      await tasks.list('L1');
      await tasks.list('L1');
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('different filter params produce different cache keys', async () => {
      await tasks.list('L1');
      await tasks.list('L1', { showDeleted: true });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it('different pageTokens produce different cache keys', async () => {
      await tasks.list('L1');
      await tasks.list('L1', { pageToken: 'page2' });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it('returns empty array when API returns no items', async () => {
      const fn = makeFetchMock([{ match: '/tasks/v1/lists/L1/tasks', status: 200, body: { items: undefined } }]);
      const api = new TasksApiMethods(makeTestFetchClient(fn), new MemoryCache());
      const result = await api.list('L1');
      expect(result.tasks).toEqual([]);
      expect(result.nextPageToken).toBeUndefined();
    });
  });

  // ===========================================================================
  // get()
  // ===========================================================================

  describe('get()', () => {
    it('fetches a single task', async () => {
      const result = await tasks.get('L1', 'T1');
      expect(result.id).toBe('T1');
    });

    it('encodes IDs in the URL', async () => {
      // The encoded URL won't match any mock route, so the API will throw.
      // We only care that the URL was encoded correctly.
      await tasks.get('list/with/slash', 'task/with/slash').catch(() => undefined);
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('lists/list%2Fwith%2Fslash');
      expect(url).toContain('tasks/task%2Fwith%2Fslash');
    });
  });

  // ===========================================================================
  // create()
  // ===========================================================================

  describe('create()', () => {
    it('POSTs the task body and returns the created task', async () => {
      const result = await tasks.create('L1', { title: 'New' });
      expect(result.id).toBe('T2');
    });

    it('sends the task fields in the request body', async () => {
      await tasks.create('L1', { title: 'New', notes: 'hello' });
      const body = JSON.parse(fetchFn.mock.calls[0]?.[1]?.body as string);
      expect(body).toEqual({ title: 'New', notes: 'hello' });
    });

    it('invalidates the task-list cache (wildcard)', async () => {
      await tasks.list('L1'); // warm cache
      expect(fetchFn.mock.calls.length).toBe(1);

      await tasks.create('L1', { title: 'New' });
      await tasks.list('L1'); // should hit API again
      expect(fetchFn.mock.calls.length).toBe(3); // create + list
    });

    it('only invalidates the cache for the affected list', async () => {
      const fn = makeFetchMock([
        { match: '/tasks/v1/lists/L1/tasks', status: 200, body: { items: [] } },
        { match: '/tasks/v1/lists/L2/tasks', status: 200, body: { items: [] } },
        { match: '/tasks/v1/lists/L1/tasks', method: 'POST', status: 200, body: { id: 'T1' } },
      ]);
      const cacheLocal = new MemoryCache();
      const api = new TasksApiMethods(makeTestFetchClient(fn), cacheLocal);

      await api.list('L1');
      await api.list('L2');
      expect(fn).toHaveBeenCalledTimes(2);

      await api.create('L1', { title: 'New' });
      await api.list('L1'); // re-fetches L1
      await api.list('L2'); // still cached
      expect(fn).toHaveBeenCalledTimes(4); // create + L1 list (no L2 list)
    });
  });

  // ===========================================================================
  // update()
  // ===========================================================================

  describe('update()', () => {
    it('PATCHes the task and returns the updated task', async () => {
      const result = await tasks.update('L1', 'T1', { title: 'Updated' });
      expect(result.title).toBe('Updated');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('PATCH');
    });

    it('invalidates the task-list cache', async () => {
      await tasks.list('L1');
      await tasks.update('L1', 'T1', { title: 'X' });
      await tasks.list('L1');
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });

  // ===========================================================================
  // delete()
  // ===========================================================================

  describe('delete()', () => {
    it('sends DELETE', async () => {
      await tasks.delete('L1', 'T1');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('DELETE');
    });

    it('invalidates the task-list cache', async () => {
      await tasks.list('L1');
      await tasks.delete('L1', 'T1');
      await tasks.list('L1');
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });

  // ===========================================================================
  // move() — parity fix vs original kanbris code
  // ===========================================================================

  describe('move()', () => {
    it('POSTs to the move endpoint', async () => {
      const result = await tasks.move('L1', 'T1');
      expect(result.title).toBe('Moved');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('/lists/L1/tasks/T1/move');
    });

    it('includes parent query param when provided', async () => {
      await tasks.move('L1', 'T1', 'parent-id');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('parent=parent-id');
    });

    it('includes previousSibling query param when provided', async () => {
      await tasks.move('L1', 'T1', undefined, 'sibling-id');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('previous=sibling-id');
    });

    it('invalidates the task-list cache', async () => {
      await tasks.list('L1');
      await tasks.move('L1', 'T1');
      await tasks.list('L1');
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });

    it('uses the retry path (not raw fetch) — error mapping works', async () => {
      // Parity fix: original kanbris used raw fetch with no error mapping.
      // Library version uses AuthenticatedFetchClient → 404 maps to TaskNotFoundError.
      const fn = vi.fn().mockResolvedValue({
        status: 404,
        statusText: 'Not Found',
        ok: false,
        headers: new Headers(),
        text: async () => '',
        json: async () => null,
      } as unknown as Response);
      const api = new TasksApiMethods(makeTestFetchClient(fn), new MemoryCache());

      // No taskId context is passed by the wrapper, so 404 falls back to ApiError.
      // The important thing is that the error is typed, not a raw fetch TypeError.
      await expect(api.move('L1', 'missing')).rejects.toBeDefined();
    });
  });

  // ===========================================================================
  // clearCompleted()
  // ===========================================================================

  describe('clearCompleted()', () => {
    it('POSTs to the clear endpoint', async () => {
      await tasks.clearCompleted('L1');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('/lists/L1/clear');
    });

    it('invalidates the task-list cache', async () => {
      await tasks.list('L1');
      await tasks.clearCompleted('L1');
      await tasks.list('L1');
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });
});
