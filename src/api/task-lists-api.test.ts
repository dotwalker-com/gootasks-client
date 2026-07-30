import { beforeEach, describe, expect, it, type vi } from 'vitest';
import { MemoryCache } from '../cache/memory-cache';
import type { CacheProvider } from '../cache/cache-provider';
import { TaskListsApi } from './task-lists-api';
import { makeFetchMock, makeTestFetchClient } from './test-helpers';

describe('TaskListsApi', () => {
  let cache: CacheProvider;
  let fetchFn: ReturnType<typeof vi.fn>;
  let lists: TaskListsApi;

  beforeEach(() => {
    cache = new MemoryCache();
    fetchFn = makeFetchMock([
      { match: '/tasks/v1/users/@me/lists', method: 'GET', status: 200, body: { items: [{ id: 'L1', title: 'My List', updated: '2026-01-01T00:00:00Z', selfLink: '...' }] } },
      { match: '/tasks/v1/lists/L1', method: 'GET', status: 200, body: { id: 'L1', title: 'My List', updated: '2026-01-01T00:00:00Z', selfLink: '...' } },
      { match: '/tasks/v1/lists/L2', method: 'GET', status: 200, body: { id: 'L2', title: 'Other', updated: '2026-01-02T00:00:00Z', selfLink: '...' } },
      { match: '/tasks/v1/users/@me/lists', method: 'POST', status: 200, body: { id: 'L3', title: 'New', updated: '2026-01-03T00:00:00Z', selfLink: '...' } },
      { match: '/tasks/v1/lists/L1', method: 'PUT', status: 200, body: { id: 'L1', title: 'Renamed', updated: '2026-01-04T00:00:00Z', selfLink: '...' } },
      { match: '/tasks/v1/lists/L1', method: 'PATCH', status: 200, body: { id: 'L1', title: 'Patched', updated: '2026-01-05T00:00:00Z', selfLink: '...' } },
      { match: '/tasks/v1/lists/L1', method: 'DELETE', status: 200 },
    ]);
    lists = new TaskListsApi(makeTestFetchClient(fetchFn), cache);
  });

  // ===========================================================================
  // list()
  // ===========================================================================

  describe('list()', () => {
    it('fetches task lists from the API', async () => {
      const result = await lists.list();
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe('L1');
    });

    it('caches the result on subsequent calls', async () => {
      await lists.list();
      await lists.list();
      await lists.list();
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('returns an empty array when the API returns no items', async () => {
      const fn = makeFetchMock([{ match: '/tasks/v1/users/@me/lists', status: 200, body: { items: undefined } }]);
      const api = new TaskListsApi(makeTestFetchClient(fn), new MemoryCache());
      const result = await api.list();
      expect(result).toEqual([]);
    });
  });

  // ===========================================================================
  // get()
  // ===========================================================================

  describe('get()', () => {
    it('fetches a single task list', async () => {
      const result = await lists.get('L1');
      expect(result.id).toBe('L1');
    });

    it('encodes the list ID in the URL', async () => {
      // The encoded URL won't match any mock route, so the API will throw.
      // We only care that the URL was encoded correctly.
      await lists.get('list/with/slashes').catch(() => undefined);
      expect(fetchFn.mock.calls[0]?.[0]).toContain('lists/list%2Fwith%2Fslashes');
    });
  });

  // ===========================================================================
  // create()
  // ===========================================================================

  describe('create()', () => {
    it('POSTs to the API and returns the new list', async () => {
      const result = await lists.create({ title: 'New' });
      expect(result.id).toBe('L3');
      expect(result.title).toBe('New');
    });

    it('sends the title in the request body', async () => {
      await lists.create({ title: 'Project Tasks' });
      const callBody = fetchFn.mock.calls[0]?.[1]?.body as string;
      expect(JSON.parse(callBody)).toEqual({ title: 'Project Tasks' });
    });

    it('invalidates the list cache so the next read fetches fresh data', async () => {
      await lists.list(); // warm cache
      expect(fetchFn.mock.calls.length).toBe(1);

      await lists.create({ title: 'New' });
      await lists.list(); // should hit API again
      expect(fetchFn.mock.calls.length).toBe(3); // create + list
    });
  });

  // ===========================================================================
  // update() / patch() / delete() / rename()
  // ===========================================================================

  describe('update()', () => {
    it('PUTs the full update', async () => {
      const result = await lists.update('L1', { title: 'Renamed' });
      expect(result.title).toBe('Renamed');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('PUT');
    });

    it('invalidates the list cache', async () => {
      await lists.list();
      await lists.update('L1', { title: 'X' });
      await lists.list();
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });

  describe('patch()', () => {
    it('PATCHes the partial update', async () => {
      const result = await lists.patch('L1', { title: 'Patched' });
      expect(result.title).toBe('Patched');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('PATCH');
    });

    it('invalidates the list cache', async () => {
      await lists.list();
      await lists.patch('L1', { title: 'X' });
      await lists.list();
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });

  describe('delete()', () => {
    it('sends DELETE', async () => {
      await lists.delete('L1');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('DELETE');
    });

    it('invalidates the list cache', async () => {
      await lists.list();
      await lists.delete('L1');
      await lists.list();
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });

  describe('rename()', () => {
    it('is an alias for update()', async () => {
      const result = await lists.rename('L1', 'Renamed');
      expect(result.title).toBe('Renamed');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('PUT');
    });

    it('invalidates the list cache', async () => {
      await lists.list();
      await lists.rename('L1', 'New Name');
      await lists.list();
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });
  });
});
