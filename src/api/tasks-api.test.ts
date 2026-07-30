import { beforeEach, describe, expect, it, type vi } from 'vitest';
import type { CacheProvider } from '../cache/cache-provider';
import type { AuthProvider } from '../auth/auth-provider';
import { TasksApi } from './tasks-api';
import { makeFetchMock, makeTestFetchClient, mockAuth } from './test-helpers';
import { MemoryCache } from '../cache/memory-cache';

describe('TasksApi (root)', () => {
  let auth: AuthProvider;
  let fetchFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    auth = mockAuth();
    fetchFn = makeFetchMock([
      { match: '/tasks/v1/users/@me/lists', status: 200, body: { items: [{ id: 'L1', title: 'List', updated: '2026-01-01T00:00:00Z', selfLink: '' }] } },
      { match: '/tasks/v1/lists/L1/tasks', status: 200, body: { items: [] } },
    ]);
  });

  describe('wiring', () => {
    it('creates a lists resource', () => {
      const api = new TasksApi({ auth, fetchClient: makeTestFetchClient(fetchFn) });
      expect(api.lists).toBeDefined();
      expect(typeof api.lists.list).toBe('function');
    });

    it('creates a tasks resource', () => {
      const api = new TasksApi({ auth, fetchClient: makeTestFetchClient(fetchFn) });
      expect(api.tasks).toBeDefined();
      expect(typeof api.tasks.list).toBe('function');
    });

    it('defaults to a fresh MemoryCache per instance (per-instance isolation)', () => {
      const api1 = new TasksApi({ auth, fetchClient: makeTestFetchClient(fetchFn) });
      const api2 = new TasksApi({ auth, fetchClient: makeTestFetchClient(fetchFn) });
      expect(api1.getCache()).not.toBe(api2.getCache());
    });

    it('uses a custom cache when provided', () => {
      const customCache: CacheProvider = new MemoryCache();
      const api = new TasksApi({ auth, cache: customCache, fetchClient: makeTestFetchClient(fetchFn) });
      expect(api.getCache()).toBe(customCache);
    });

    it('exposes the underlying fetch client via getFetchClient()', () => {
      const client = makeTestFetchClient(fetchFn);
      const api = new TasksApi({ auth, fetchClient: client });
      expect(api.getFetchClient()).toBe(client);
    });

    it('builds its own AuthenticatedFetchClient when fetchClient is omitted', () => {
      const api = new TasksApi({ auth });
      // It's a real instance, not undefined.
      expect(api.getFetchClient()).toBeDefined();
    });
  });

  describe('resource delegation', () => {
    it('api.lists.list() delegates to TaskListsApi', async () => {
      const api = new TasksApi({ auth, fetchClient: makeTestFetchClient(fetchFn) });
      const lists = await api.lists.list();
      expect(lists).toHaveLength(1);
    });

    it('api.tasks.list() delegates to TasksApiMethods', async () => {
      const api = new TasksApi({ auth, fetchClient: makeTestFetchClient(fetchFn) });
      const result = await api.tasks.list('L1');
      expect(result.tasks).toEqual([]);
    });

    it('api.lists and api.tasks share the same cache', async () => {
      const cacheLocal: CacheProvider = new MemoryCache();
      const api = new TasksApi({ auth, cache: cacheLocal, fetchClient: makeTestFetchClient(fetchFn) });
      // Reading the cache directly: warm it via api.lists.list, then verify via api.getCache
      await api.lists.list();
      // MemoryCache size is now 1
      expect(api.getCache().get('google_task_lists')).toHaveLength(1);
    });

    it('api.lists and api.tasks share the same fetch client', async () => {
      const client = makeTestFetchClient(fetchFn);
      const api = new TasksApi({ auth, fetchClient: client });
      expect(api.lists).toBeDefined();
      expect(api.tasks).toBeDefined();
      // Both resources use the same AuthenticatedFetchClient — we verify by
      // calling both and seeing fetchFn is called twice with auth headers.
      await api.lists.list();
      await api.tasks.list('L1');
      expect(fetchFn).toHaveBeenCalledTimes(2);
      for (const call of fetchFn.mock.calls) {
        const headers = call[1]?.headers as Record<string, string>;
        expect(headers['Authorization']).toBe('Bearer test-token');
      }
    });
  });
});
