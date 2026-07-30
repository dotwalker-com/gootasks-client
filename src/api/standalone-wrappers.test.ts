import { afterEach, beforeEach, describe, expect, it, type vi } from 'vitest';
import { resetDefaultClient, setDefaultClient } from './configure';
import { TasksApi } from './tasks-api';
import {
  clearCompletedTasks,
  createTask,
  createTaskList,
  deleteTask,
  deleteTaskList,
  getTaskList,
  getTaskLists,
  getTasks,
  moveTask,
  patchTaskList,
  renameTaskList,
  updateTask,
  updateTaskList,
} from './standalone-wrappers';
import { makeFetchMock, makeTestFetchClient, mockAuth } from './test-helpers';

describe('standalone wrappers', () => {
  let fetchFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchFn = makeFetchMock([
      // Task lists (full paths including /tasks/v1 prefix)
      { match: '/tasks/v1/users/@me/lists', method: 'GET', status: 200, body: { items: [{ id: 'L1', title: 'My List', updated: '2026-01-01T00:00:00Z', selfLink: '' }] } },
      { match: '/tasks/v1/lists/L1', method: 'GET', status: 200, body: { id: 'L1', title: 'My List', updated: '2026-01-01T00:00:00Z', selfLink: '' } },
      { match: '/tasks/v1/users/@me/lists', method: 'POST', status: 200, body: { id: 'L3', title: 'New', updated: '', selfLink: '' } },
      { match: '/tasks/v1/lists/L1', method: 'PUT', status: 200, body: { id: 'L1', title: 'Renamed', updated: '', selfLink: '' } },
      { match: '/tasks/v1/lists/L1', method: 'PATCH', status: 200, body: { id: 'L1', title: 'Patched', updated: '', selfLink: '' } },
      { match: '/tasks/v1/lists/L1', method: 'DELETE', status: 200 },
      // Tasks
      { match: '/tasks/v1/lists/L1/tasks', method: 'GET', status: 200, body: { items: [{ id: 'T1', title: 'Task 1' }], nextPageToken: 'p2' } },
      { match: '/tasks/v1/lists/L1/tasks', method: 'POST', status: 200, body: { id: 'T2', title: 'Created' } },
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'PATCH', status: 200, body: { id: 'T1', title: 'Updated' } },
      { match: '/tasks/v1/lists/L1/tasks/T1', method: 'DELETE', status: 200 },
      { match: '/tasks/v1/lists/L1/tasks/T1/move', method: 'POST', status: 200, body: { id: 'T1' } },
      { match: '/tasks/v1/lists/L1/clear', method: 'POST', status: 200 },
    ]);
    // configure() builds its own fetch client; for tests we want to inject
    // a mock fetch client, so we use setDefaultClient(new TasksApi(...)).
    setDefaultClient(new TasksApi({ auth: mockAuth(), fetchClient: makeTestFetchClient(fetchFn) }));
  });

  afterEach(() => {
    resetDefaultClient();
  });

  describe('not configured', () => {
    // Use try/catch instead of expect().rejects — Vitest detects synchronous
    // throws inside expect().rejects as "unhandled rejection" before the
    // matcher attaches a handler.
    beforeEach(() => {
      resetDefaultClient();
    });

    async function expectNotConfigured(fn: () => Promise<unknown>): Promise<void> {
      let err: unknown;
      try {
        await fn();
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toMatch(/No default client configured/);
    }

    it('getTaskLists throws NOT_CONFIGURED', () => expectNotConfigured(getTaskLists));
    it('getTaskList throws NOT_CONFIGURED', () => expectNotConfigured(() => getTaskList('L1')));
    it('createTaskList throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => createTaskList('X')));
    it('renameTaskList throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => renameTaskList('L1', 'X')));
    it('updateTaskList throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => updateTaskList('L1', { title: 'X' })));
    it('patchTaskList throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => patchTaskList('L1', { title: 'X' })));
    it('deleteTaskList throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => deleteTaskList('L1')));
    it('getTasks throws NOT_CONFIGURED', () => expectNotConfigured(() => getTasks('L1')));
    it('createTask throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => createTask('L1', { title: 'X' })));
    it('updateTask throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => updateTask('L1', 'T1', { title: 'X' })));
    it('deleteTask throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => deleteTask('L1', 'T1')));
    it('moveTask throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => moveTask('L1', 'T1')));
    it('clearCompletedTasks throws NOT_CONFIGURED', () =>
      expectNotConfigured(() => clearCompletedTasks('L1')));
  });

  describe('task-list wrappers', () => {
    it('getTaskLists() delegates to api.lists.list()', async () => {
      const result = await getTaskLists();
      expect(result).toHaveLength(1);
    });

    it('getTaskList(id) delegates to api.lists.get()', async () => {
      const result = await getTaskList('L1');
      expect(result.id).toBe('L1');
    });

    it('createTaskList(title) wraps title into an object', async () => {
      const result = await createTaskList('New List');
      expect(result.id).toBe('L3');
      const body = JSON.parse(fetchFn.mock.calls[0]?.[1]?.body as string);
      expect(body).toEqual({ title: 'New List' });
    });

    it('renameTaskList() delegates to api.lists.rename()', async () => {
      const result = await renameTaskList('L1', 'New');
      expect(result.title).toBe('Renamed');
    });

    it('updateTaskList() delegates to api.lists.update()', async () => {
      const result = await updateTaskList('L1', { title: 'New' });
      expect(result.title).toBe('Renamed');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('PUT');
    });

    it('patchTaskList() delegates to api.lists.patch()', async () => {
      const result = await patchTaskList('L1', { title: 'New' });
      expect(result.title).toBe('Patched');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('PATCH');
    });

    it('deleteTaskList() delegates to api.lists.delete()', async () => {
      await deleteTaskList('L1');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('DELETE');
    });
  });

  describe('task wrappers', () => {
    it('getTasks(listId) — options signature', async () => {
      const result = await getTasks('L1');
      expect(result.tasks).toHaveLength(1);
      expect(result.nextPageToken).toBe('p2');
    });

    it('getTasks(listId, options) — full options signature', async () => {
      const result = await getTasks('L1', { maxResults: 5 });
      expect(result.tasks).toHaveLength(1);
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('maxResults=5');
    });

    it('getTasks(listId, maxResults, pageToken) — legacy signature', async () => {
      const result = await getTasks('L1', 5, 'page2');
      expect(result.tasks).toHaveLength(1);
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('maxResults=5');
      expect(url).toContain('pageToken=page2');
    });

    it('createTask(listId, task) delegates to api.tasks.create()', async () => {
      const result = await createTask('L1', { title: 'New' });
      expect(result.id).toBe('T2');
    });

    it('updateTask(listId, taskId, updates) delegates to api.tasks.update()', async () => {
      const result = await updateTask('L1', 'T1', { title: 'New' });
      // Route returns `{ id: 'T1', title: 'Updated' }` for PATCH /tasks/T1
      expect(result.title).toBe('Updated');
    });

    it('deleteTask(listId, taskId) delegates to api.tasks.delete()', async () => {
      await deleteTask('L1', 'T1');
      expect(fetchFn.mock.calls[0]?.[1]?.method).toBe('DELETE');
    });

    it('moveTask(listId, taskId, parent?, previousSibling?) delegates to api.tasks.move()', async () => {
      await moveTask('L1', 'T1', 'parent-1', 'sibling-1');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('/lists/L1/tasks/T1/move');
      expect(url).toContain('parent=parent-1');
      expect(url).toContain('previous=sibling-1');
    });

    it('clearCompletedTasks(listId) delegates to api.tasks.clearCompleted()', async () => {
      await clearCompletedTasks('L1');
      const url = fetchFn.mock.calls[0]?.[0] as string;
      expect(url).toContain('/lists/L1/clear');
    });
  });

  describe('with class API', () => {
    it('class API and wrappers can coexist (independent configurations)', async () => {
      // The class API uses its own configuration; wrappers use the default.
      const classApi = new TasksApi({
        auth: mockAuth('class-token'),
        fetchClient: makeTestFetchClient(makeFetchMock([]), 'class-token'),
      });
      // The class API's call would hit its own client. Wrappers continue using the default.
      expect(classApi).toBeDefined();
      const lists = await getTaskLists();
      expect(lists).toHaveLength(1);
    });
  });
});
