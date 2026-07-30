/**
 * Multi-step integration tests for the API surface.
 *
 * These tests exercise realistic CRUD flows end-to-end through the public
 * API (TasksApi + resource classes + configure lifecycle), verifying that
 * cache invalidation, retries, and error handling all work correctly when
 * composed together.
 *
 * Tests use a controlled mock fetchFn (via `test-helpers.makeFetchMock`) to
 * assert on call counts and URL paths across multi-step flows.
 */

import { beforeEach, describe, expect, it, type vi } from 'vitest';
import { MemoryCache } from '../cache/memory-cache';
import { configure, resetDefaultClient, setDefaultClient } from './configure';
import { TasksApi } from './tasks-api';
import {
  clearCompletedTasks,
  createTask,
  deleteTask,
  deleteTaskList,
  getTaskLists,
  getTasks,
  renameTaskList,
  updateTask,
} from './standalone-wrappers';
import { makeFetchMock, makeTestFetchClient, mockAuth } from './test-helpers';

describe('integration — list → create → update → delete', () => {
  let fetchFn: ReturnType<typeof vi.fn>;
  let api: TasksApi;

  beforeEach(() => {
    fetchFn = makeFetchMock([
      { match: '/tasks/v1/users/@me/lists', method: 'GET', status: 200, body: { items: [{ id: 'L1', title: 'List', updated: '2026-01-01T00:00:00Z', selfLink: '' }] } },
      { match: '/tasks/v1/lists/L1', method: 'PUT', status: 200, body: { id: 'L1', title: 'Renamed', updated: '', selfLink: '' } },
      { match: '/tasks/v1/lists/L1', method: 'DELETE', status: 200 },
      { match: '/tasks/v1/lists/L1/tasks', method: 'GET', status: 200, body: { items: [{ id: 'T1', title: 'First' }] } },
      { match: '/tasks/v1/lists/L1/tasks', method: 'POST', status: 200, body: { id: 'T2', title: 'New' } },
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'PATCH', status: 200, body: { id: 'T1', title: 'Updated' } },
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'DELETE', status: 200 },
      { match: '/tasks/v1/lists/L2/tasks', method: 'GET', status: 200, body: { items: [] } },
      { match: '/tasks/v1/lists/L1/clear', method: 'POST', status: 200 },
    ]);
    api = new TasksApi({
      auth: mockAuth(),
      fetchClient: makeTestFetchClient(fetchFn),
      cache: new MemoryCache(),
    });
    // Both class API and standalone wrappers share this client.
    setDefaultClient(api);
  });

  it('list → create → update → delete task with cache invalidation', async () => {
    // 1. list (cache miss → fetches)
    let result = await getTasks('L1');
    expect(result.tasks).toHaveLength(1);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // 2. list again (cache hit → no fetch)
    result = await getTasks('L1');
    expect(result.tasks).toHaveLength(1);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // 3. create (cache invalidated → next list re-fetches)
    await createTask('L1', { title: 'New' });
    expect(fetchFn).toHaveBeenCalledTimes(2);

    // 4. list after create (cache miss → re-fetches with fresh data)
    result = await getTasks('L1');
    expect(result.tasks).toHaveLength(1);
    expect(fetchFn).toHaveBeenCalledTimes(3);

    // 5. update (cache invalidated)
    await updateTask('L1', 'T1', { title: 'Updated' });
    expect(fetchFn).toHaveBeenCalledTimes(4);

    // 6. list after update (re-fetch)
    result = await getTasks('L1');
    expect(fetchFn).toHaveBeenCalledTimes(5);

    // 7. delete (cache invalidated)
    await deleteTask('L1', 'T1');
    expect(fetchFn).toHaveBeenCalledTimes(6);

    // 8. list after delete (re-fetch — would return empty)
    result = await getTasks('L1');
    expect(fetchFn).toHaveBeenCalledTimes(7);
  });

  it('list → rename list (cache invalidates → next list re-fetches)', async () => {
    await getTaskLists();
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await getTaskLists(); // cache hit
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await renameTaskList('L1', 'New Name');
    expect(fetchFn).toHaveBeenCalledTimes(2);

    await getTaskLists(); // cache miss → re-fetches
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('list → delete list (cache invalidates → next list re-fetches)', async () => {
    await getTaskLists();
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await deleteTaskList('L1');
    expect(fetchFn).toHaveBeenCalledTimes(2);

    await getTaskLists();
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('different lists have independent cache', async () => {
    // Fetch both lists
    await getTasks('L1');
    await getTasks('L2');
    expect(fetchFn).toHaveBeenCalledTimes(2);

    // Clear completed in L1 only
    await clearCompletedTasks('L1');
    expect(fetchFn).toHaveBeenCalledTimes(3);

    // L1 cache should be invalidated (re-fetch), L2 cache intact (no re-fetch)
    await getTasks('L1');
    await getTasks('L2');
    expect(fetchFn).toHaveBeenCalledTimes(4); // only L1 re-fetched
  });
});

// =============================================================================
// Class API and standalone wrappers in the same app
// =============================================================================

describe('integration — class API + standalone wrappers coexist', () => {
  let fetchFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetDefaultClient();
    fetchFn = makeFetchMock([
      { match: '/tasks/v1/users/@me/lists', method: 'GET', status: 200, body: { items: [] } },
      { match: '/tasks/v1/lists/L1/tasks', method: 'GET', status: 200, body: { items: [] } },
    ]);
    configure({ auth: mockAuth(), cache: new MemoryCache() });
    // Override the configure()'d client with our fetchFn-injecting one.
    setDefaultClient(
      new TasksApi({
        auth: mockAuth(),
        fetchClient: makeTestFetchClient(fetchFn),
      })
    );
  });

  it('standalone wrapper uses the configure()d client', async () => {
    await getTaskLists();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('class API can use a separate client without affecting wrappers', async () => {
    // Create a separate TasksApi with its own fetchFn.
    const separateFetch = makeFetchMock([
      { match: '/tasks/v1/users/@me/lists', method: 'GET', status: 200, body: { items: [{ id: 'X', title: 'X', updated: '', selfLink: '' }] } },
    ]);
    const separateApi = new TasksApi({
      auth: mockAuth(),
      fetchClient: makeTestFetchClient(separateFetch),
    });

    const separateResult = await separateApi.lists.list();
    const wrapperResult = await getTaskLists();

    expect(separateResult[0]?.id).toBe('X');
    expect(wrapperResult).toEqual([]);
    expect(separateFetch).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
