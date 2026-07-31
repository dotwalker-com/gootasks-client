/**
 * Google Tasks API resource for managing task lists.
 *
 * Provides full CRUD on task lists plus a `rename` convenience method.
 * Wired with an `AuthenticatedFetchClient` for HTTP and a `CacheProvider`
 * for memoization.
 *
 * Cache strategy:
 *   - `list()` uses key `google_task_lists` with 5-minute TTL.
 *   - Mutating methods (`create`, `update`, `patch`, `delete`, `rename`)
 *     invalidate `google_task_lists` so subsequent reads see fresh data.
 */

import type { CacheProvider } from '../cache/cache-provider.js';
import { type GoogleTaskList } from './types.js';
import type { AuthenticatedFetchClient } from '../utils/fetch-client.js';

const BASE_URL = 'https://tasks.googleapis.com/tasks/v1';

/** Cache TTL for the list-of-task-lists query (5 minutes). */
const LIST_TTL_MS = 5 * 60 * 1000;

/** Cache key for the list of all task lists. */
const LIST_CACHE_KEY = 'google_task_lists';

export class TaskListsApi {
  constructor(
    private readonly fetch: AuthenticatedFetchClient,
    private readonly cache: CacheProvider
  ) {}

  /** List all task lists for the authenticated user. */
  async list(): Promise<GoogleTaskList[]> {
    const cached = this.cache.get<GoogleTaskList[]>(LIST_CACHE_KEY);
    if (cached) {
      return cached;
    }

    const data = await this.fetch.getJson<{ items?: GoogleTaskList[] }>(
      `${BASE_URL}/users/@me/lists`
    );
    const items = data.items ?? [];
    this.cache.set(LIST_CACHE_KEY, items, LIST_TTL_MS);
    return items;
  }

  /** Get a single task list by ID. */
  async get(taskListId: string): Promise<GoogleTaskList> {
    return this.fetch.getJson<GoogleTaskList>(`${BASE_URL}/lists/${encodeURIComponent(taskListId)}`);
  }

  /** Create a new task list. Invalidates the list cache. */
  async create(input: { title: string }): Promise<GoogleTaskList> {
    const created = await this.fetch.postJson<GoogleTaskList>(`${BASE_URL}/users/@me/lists`, input);
    this.cache.clear(LIST_CACHE_KEY);
    return created;
  }

  /** Replace a task list (PUT — full update). Invalidates the list cache. */
  async update(taskListId: string, input: { title: string }): Promise<GoogleTaskList> {
    const updated = await this.fetch.putJson<GoogleTaskList>(
      `${BASE_URL}/lists/${encodeURIComponent(taskListId)}`,
      input
    );
    this.cache.clear(LIST_CACHE_KEY);
    return updated;
  }

  /** Partially update a task list (PATCH). Invalidates the list cache. */
  async patch(taskListId: string, input: Partial<{ title: string }>): Promise<GoogleTaskList> {
    const patched = await this.fetch.patchJson<GoogleTaskList>(
      `${BASE_URL}/lists/${encodeURIComponent(taskListId)}`,
      input
    );
    this.cache.clear(LIST_CACHE_KEY);
    return patched;
  }

  /** Delete a task list. Invalidates the list cache. */
  async delete(taskListId: string): Promise<void> {
    await this.fetch.delete(`${BASE_URL}/lists/${encodeURIComponent(taskListId)}`);
    this.cache.clear(LIST_CACHE_KEY);
  }

  /** Rename a task list. Alias for `update({ title })`. Invalidates the list cache. */
  async rename(taskListId: string, newTitle: string): Promise<GoogleTaskList> {
    return this.update(taskListId, { title: newTitle });
  }
}
