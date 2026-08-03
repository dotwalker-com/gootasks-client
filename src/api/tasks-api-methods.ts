/**
 * Google Tasks API resource for managing tasks within a task list.
 *
 * Provides CRUD plus `move` and `clearCompleted`. Wired with an
 * `AuthenticatedFetchClient` for HTTP (handles auth + rate-limit retry +
 * error mapping) and a `CacheProvider` for memoization.
 *
 * Cache strategy:
 *   - `list()` uses a key that includes all filter parameters, with 2-minute TTL.
 *     Different filters produce different cache keys (no cross-filter leakage).
 *   - Mutating methods (`create`, `update`, `delete`, `move`, `clearCompleted`)
 *     invalidate `google_tasks_${taskListId}_*` (wildcard) so the next read
 *     fetches fresh data.
 *
 * Parity fix (H2 from plan): `moveTask` uses `AuthenticatedFetchClient` (with
 * retry + error mapping) instead of the raw fetch that the original Kanbris
 * code used (which bypassed retry).
 */

import type { CacheProvider } from '../cache/cache-provider.js';
import {
  DEFAULT_GET_TASKS_FIELDS,
  type GoogleTask,
  type GoogleTasksResponse,
  type GetTasksOptions,
  type GetTasksResult,
} from './types.js';
import type { AuthenticatedFetchClient } from '../utils/fetch-client.js';
import { appendValidatedDateParam } from '../utils/rfc3339.js';

const BASE_URL = 'https://tasks.googleapis.com/tasks/v1';

/** Cache TTL for individual task queries (2 minutes). */
const TASK_TTL_MS = 2 * 60 * 1000;

/**
 * Build a cache key for a tasks-list query.
 *
 * Includes all filter parameters so different queries produce different keys
 * (no cross-filter leakage). Keys have the shape:
 *   `google_tasks_${listId}_${maxResults|all}_${pageToken|first}[_filter1_filter2...]`
 */
function buildTasksCacheKey(taskListId: string, options?: GetTasksOptions): string {
  const maxResults = options?.maxResults;
  const pageToken = options?.pageToken;
  const filterParams = options
    ? [
        options.updatedMin ? `uMin:${options.updatedMin}` : null,
        options.showDeleted !== undefined ? `showDel:${options.showDeleted}` : null,
        options.showCompleted !== undefined ? `showComp:${options.showCompleted}` : null,
        options.showHidden !== undefined ? `showHid:${options.showHidden}` : null,
        options.showAssigned !== undefined ? `showAsn:${options.showAssigned}` : null,
        options.dueMin ? `dueMin:${options.dueMin}` : null,
        options.dueMax ? `dueMax:${options.dueMax}` : null,
        options.completedMin ? `compMin:${options.completedMin}` : null,
        options.completedMax ? `compMax:${options.completedMax}` : null,
      ]
        .filter((p): p is string => p !== null)
        .join('_')
    : '';
  const base = `google_tasks_${taskListId}_${maxResults ?? 'all'}_${pageToken ?? 'first'}`;
  return filterParams ? `${base}_${filterParams}` : base;
}

/**
 * Build the URL for a tasks-list query.
 *
 * Includes the default field mask when no custom `fields` option is given,
 * reducing payload by 30-50% compared to full retrieval.
 */
function buildTasksListUrl(taskListId: string, options?: GetTasksOptions): string {
  const params = new URLSearchParams();

  // Sensible defaults — Kanbris always includes these.
  params.append('showCompleted', 'true');
  params.append('showHidden', 'true');

  if (options) {
    if (options.showCompleted !== undefined) {
      params.append('showCompleted', String(options.showCompleted));
    }
    if (options.showHidden !== undefined) {
      params.append('showHidden', String(options.showHidden));
    }
    if (options.showDeleted) params.append('showDeleted', 'true');
    if (options.showAssigned) params.append('showAssigned', 'true');

    // Date filters — RFC 3339 validation prevents wasted API quota.
    appendValidatedDateParam(params, 'updatedMin', options.updatedMin);
    appendValidatedDateParam(params, 'dueMin', options.dueMin);
    appendValidatedDateParam(params, 'dueMax', options.dueMax);
    appendValidatedDateParam(params, 'completedMin', options.completedMin);
    appendValidatedDateParam(params, 'completedMax', options.completedMax);

    // Field masking for partial response.
    params.append('fields', options.fields ?? DEFAULT_GET_TASKS_FIELDS);
  } else {
    params.append('fields', DEFAULT_GET_TASKS_FIELDS);
  }

  if (options?.maxResults !== undefined) {
    params.append('maxResults', String(options.maxResults));
  }
  if (options?.pageToken) {
    params.append('pageToken', options.pageToken);
  }

  return `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks?${params.toString()}`;
}

export class TasksApiMethods {
  constructor(
    private readonly fetch: AuthenticatedFetchClient,
    private readonly cache: CacheProvider
  ) {}

  /** List tasks in a task list. Supports pagination + field filtering. */
  async list(taskListId: string, options?: GetTasksOptions): Promise<GetTasksResult> {
    const cacheKey = buildTasksCacheKey(taskListId, options);
    const cached = this.cache.get<GetTasksResult>(cacheKey);
    if (cached) {
      return cached;
    }

    const url = buildTasksListUrl(taskListId, options);
    const data = await this.fetch.getJson<GoogleTasksResponse>(url);
    const result: GetTasksResult = {
      tasks: data.items ?? [],
      nextPageToken: data.nextPageToken,
    };
    this.cache.set(cacheKey, result, TASK_TTL_MS);
    return result;
  }

  /** Get a single task by list + task ID. */
  async get(taskListId: string, taskId: string): Promise<GoogleTask> {
    return this.fetch.getJson<GoogleTask>(
      `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`
    );
  }

  /** Create a task. Invalidates all cached task-list pages for the list. */
  async create(taskListId: string, task: Partial<GoogleTask>): Promise<GoogleTask> {
    // Extract parent/previous — per API spec they are query params, not body fields.
    const { parent } = task;
    const previous = (task as { previous?: string }).previous;
    const body = { ...task } as Record<string, unknown>;
    delete body.parent;
    delete body.previous;

    const params = new URLSearchParams();
    if (parent) params.append('parent', parent);
    if (previous) params.append('previous', previous);

    const query = params.toString();
    const url = query
      ? `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks?${query}`
      : `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks`;

    const created = await this.fetch.postJson<GoogleTask>(url, body);
    this.cache.clear(`google_tasks_${taskListId}_*`);
    return created;
  }

  /** Patch a task. Invalidates all cached task-list pages for the list. */
  async update(
    taskListId: string,
    taskId: string,
    updates: Partial<GoogleTask>
  ): Promise<GoogleTask> {
    const updated = await this.fetch.patchJson<GoogleTask>(
      `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
      updates
    );
    this.cache.clear(`google_tasks_${taskListId}_*`);
    return updated;
  }

  /** Delete a task. Invalidates all cached task-list pages for the list. */
  async delete(taskListId: string, taskId: string): Promise<void> {
    await this.fetch.delete(
      `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`
    );
    this.cache.clear(`google_tasks_${taskListId}_*`);
  }

  /**
   * Move a task to a new parent or position.
   *
   * Parity fix vs original Kanbris code: uses `AuthenticatedFetchClient.fetch`
   * (with auth + retry + error mapping) instead of the raw fetch the original
   * used. 429 responses are now retried; non-2xx errors are mapped to the
   * appropriate `GoogleTasksApiError` subclass.
   */
  async move(
    taskListId: string,
    taskId: string,
    parentId?: string,
    previousSiblingId?: string
  ): Promise<GoogleTask> {
    const params = new URLSearchParams();
    if (parentId) params.append('parent', parentId);
    if (previousSiblingId) params.append('previous', previousSiblingId);

    const url = `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}/move?${params.toString()}`;

    const moved = await this.fetch.postJson<GoogleTask>(url, {});
    this.cache.clear(`google_tasks_${taskListId}_*`);
    return moved;
  }

  /**
   * Clear all completed tasks in a list.
   * Invalidates all cached task-list pages for the list.
   */
  async clearCompleted(taskListId: string): Promise<void> {
    await this.fetch.fetch(
      `${BASE_URL}/lists/${encodeURIComponent(taskListId)}/clear`,
      { method: 'POST' }
    );
    this.cache.clear(`google_tasks_${taskListId}_*`);
  }
}
