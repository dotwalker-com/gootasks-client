/**
 * TasksApi — top-level client composing task-list and task resources.
 *
 * Provides two ways to access the API:
 *
 *   1. **Class API** — instantiate `new TasksApi({ auth, cache? })` and use
 *      `api.lists.list()` / `api.tasks.create()` etc. Recommended for apps
 *      with a single configuration.
 *
 *   2. **Standalone wrappers** — call `configure({ auth, cache? })` once,
 *      then use `getTasks()` / `createTask()` etc. Recommended for scripts
 *      and ergonomic one-liners.
 *
 * Both paths use the same underlying resource classes; the wrappers are
 * just thin delegators to a configured instance.
 */

import type { AuthProvider } from '../auth/auth-provider.js';
import type { CacheProvider } from '../cache/cache-provider.js';
import { MemoryCache } from '../cache/memory-cache.js';
import type { RateLimitConfig } from '../utils/rate-limiter.js';
import { AuthenticatedFetchClient } from '../utils/fetch-client.js';
import { TaskListsApi } from './task-lists-api.js';
import { TasksApiMethods } from './tasks-api-methods.js';

export interface TasksApiOptions {
  /** Auth provider supplying the Bearer token for each request. */
  auth: AuthProvider;
  /**
   * Cache provider. Defaults to a fresh `MemoryCache` (per-instance — safe
   * to share across users only if you namespace keys yourself).
   */
  cache?: CacheProvider;
  /** Partial override of the rate-limit configuration. */
  rateLimit?: Partial<RateLimitConfig>;
  /**
   * Pre-built fetch client. Use this for tests / DI to inject a custom
   * client. When omitted, a new `AuthenticatedFetchClient` is built from
   * `auth` and `rateLimit`.
   */
  fetchClient?: AuthenticatedFetchClient;
}

export class TasksApi {
  /** Resource for task-list CRUD. */
  readonly lists: TaskListsApi;
  /** Resource for task CRUD + move + clearCompleted. */
  readonly tasks: TasksApiMethods;

  private readonly fetch: AuthenticatedFetchClient;
  private readonly cache: CacheProvider;

  constructor(opts: TasksApiOptions) {
    this.cache = opts.cache ?? new MemoryCache();
    this.fetch =
      opts.fetchClient ??
      new AuthenticatedFetchClient({
        auth: opts.auth,
        // Conditionally include rateLimit so we don't pass `undefined` to an
        // optional field (which violates exactOptionalPropertyTypes).
        ...(opts.rateLimit !== undefined ? { config: opts.rateLimit } : {}),
      });
    this.lists = new TaskListsApi(this.fetch, this.cache);
    this.tasks = new TasksApiMethods(this.fetch, this.cache);
  }

  /** The underlying cache — useful for tests / inspection. */
  getCache(): CacheProvider {
    return this.cache;
  }

  /** The underlying fetch client — useful for advanced custom calls. */
  getFetchClient(): AuthenticatedFetchClient {
    return this.fetch;
  }
}
