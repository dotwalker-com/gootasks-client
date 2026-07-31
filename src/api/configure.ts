/**
 * `configure()` lifecycle for the standalone function wrappers.
 *
 * Per Critic C1, the library exposes an explicit `configure({ auth, cache })`
 * function instead of a hidden global singleton. Standalone wrappers
 * (`getTasks()`, `createTask()`, etc.) call `getDefaultClient()` to find
 * the configured instance; if none is configured, they throw a clear
 * `NOT_CONFIGURED` error rather than silently failing.
 *
 * Usage:
 *
 *   import { configure, getTasks } from '@dotwalker-com/gootasks-client';
 *
 *   configure({ auth: myAuthProvider });
 *   const { tasks } = await getTasks('list-id');
 *
 * For multi-tenant or test scenarios, prefer the class API (`new TasksApi(...)`)
 * which keeps configuration local.
 */

import type { AuthProvider } from '../auth/auth-provider.js';
import type { CacheProvider } from '../cache/cache-provider.js';
import { GoogleTasksApiError } from '../errors/index.js';
import type { TasksApiOptions } from './tasks-api.js';
import { TasksApi } from './tasks-api.js';

let defaultClient: TasksApi | undefined;

/**
 * Build a `TasksApi` and install it as the default for standalone wrappers.
 *
 * Calling `configure()` again replaces the previous default. Calling with
 * `undefined` or `{}` is an error (use `resetDefaultClient()` to clear).
 *
 * @returns The newly-installed `TasksApi` instance.
 */
export function configure(opts: Omit<TasksApiOptions, 'fetchClient'>): TasksApi {
  defaultClient = new TasksApi(opts);
  return defaultClient;
}

/**
 * Returns the currently configured default client.
 *
 * @throws `GoogleTasksApiError` with `code: "NOT_CONFIGURED"` if no client
 *         has been configured.
 */
export function getDefaultClient(): TasksApi {
  if (defaultClient === undefined) {
    throw new GoogleTasksApiError(
      'No default client configured. Call configure({ auth }) before using standalone wrappers, or use `new TasksApi(...)` for explicit instantiation.',
      'NOT_CONFIGURED',
      false
    );
  }
  return defaultClient;
}

/**
 * Replace the current default client with a pre-built instance.
 * Primarily useful for tests that want to inject a mocked client.
 */
export function setDefaultClient(client: TasksApi): void {
  defaultClient = client;
}

/**
 * Clear the default client. After calling this, standalone wrappers will
 * throw `NOT_CONFIGURED` until `configure()` is called again.
 */
export function resetDefaultClient(): void {
  defaultClient = undefined;
}

/** Test/inspection helper: is a default client configured? */
export function hasDefaultClient(): boolean {
  return defaultClient !== undefined;
}

/** Re-export the error for convenience (avoid consumers needing to import from `../errors`). */
export type { AuthProvider, CacheProvider };
