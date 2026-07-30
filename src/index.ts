/**
 * @dotwalker-com/gootasks-client
 *
 * Browser-first TypeScript client for the Google Tasks API.
 *
 * Public API surface — populated by subsequent phases:
 *   - Phase 2: types ✓
 *   - Phase 3: error hierarchy ✓
 *   - Phase 4: auth, rate limiter, RFC 3339 utilities ✓
 *   - Phase 5: CacheProvider interface and MemoryCache ✓
 *   - Phase 6: TasksApi + TaskListsApi + TasksApiMethods + configure + wrappers ✓
 *
 * Wildcard re-exports are forbidden by the ESLint config to keep the public
 * API explicit. Each phase adds explicit named exports below.
 *
 * Internal modules (NOT re-exported):
 *   - src/utils/fetch-client.ts (AuthenticatedFetchClient) — exposed indirectly
 *     via `TasksApi.getFetchClient()` for advanced custom calls.
 */

export const VERSION = '0.1.0';

// =============================================================================
// Public type surface (Phase 2)
// =============================================================================

export type {
  TaskLink,
  AssignmentInfo,
  TaskStatus,
  GoogleTask,
  GoogleTaskList,
  GoogleTaskListsResponse,
  GoogleTasksResponse,
  GoogleTaskCreateRequest,
  GoogleTaskUpdateRequest,
  GetTasksOptions,
  GetTasksResult,
} from './api/types';

export { DEFAULT_GET_TASKS_FIELDS, isGoogleTask, isGoogleTaskList } from './api/types';

// =============================================================================
// Public error surface (Phase 3)
// =============================================================================

export {
  GoogleTasksApiError,
  AuthenticationFailedError,
  PermissionDeniedError,
  TaskNotFoundError,
  TaskListNotFoundError,
  RateLimitError,
  ApiError,
  createErrorFromResponse,
  isRetryableError,
} from './errors';

export type { CreateErrorContext } from './errors';

// =============================================================================
// Public auth + rate-limit + utility surface (Phase 4)
// =============================================================================

export type { AuthProvider } from './auth/auth-provider';

export type { RateLimitConfig, BackoffOptions } from './utils/rate-limiter';
export { DEFAULT_RATE_LIMIT_CONFIG, parseRetryAfterHeader, calculateBackoffWithJitter } from './utils/rate-limiter';

export { isValidRfc3339, appendValidatedDateParam } from './utils/rfc3339';

export { sleep } from './utils/sleep';

// =============================================================================
// Public cache surface (Phase 5)
// =============================================================================

export type { CacheProvider } from './cache/cache-provider';
export { MemoryCache } from './cache/memory-cache';

// =============================================================================
// Public API surface (Phase 6)
// =============================================================================

export { TasksApi } from './api/tasks-api';
export type { TasksApiOptions } from './api/tasks-api';
export { TaskListsApi } from './api/task-lists-api';
export { TasksApiMethods } from './api/tasks-api-methods';

export {
  configure,
  getDefaultClient,
  setDefaultClient,
  resetDefaultClient,
  hasDefaultClient,
} from './api/configure';

export {
  getTaskLists,
  getTaskList,
  createTaskList,
  renameTaskList,
  updateTaskList,
  patchTaskList,
  deleteTaskList,
  getTasks,
  createTask,
  updateTask,
  deleteTask,
  moveTask,
  clearCompletedTasks,
} from './api/standalone-wrappers';
