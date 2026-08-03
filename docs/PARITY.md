# Parity Matrix: Kanbris `google-tasks-api.ts` → `@dotwalker-com/gootasks-client`

This document records every behavior the library preserves verbatim from the
original Kanbris implementation, every behavior intentionally changed, and
every behavior added. It exists to:

1. Make Phase 9 migration auditable — Kanbris reviewers can compare this
   matrix against their existing usage to confirm semantics.
2. Catch unintended regressions — every `intentional change` line was a
   conscious decision; future drift should be visible in this file.

For Google Tasks API endpoint coverage, see [COVERAGE.md](../COVERAGE.md).

## Legend

- **PRESERVED** — behavior is identical to the original Kanbris code.
- **INTENTIONAL CHANGE** — behavior differs; rationale documented.
- **ADDED** — new behavior not present in the original Kanbris code.

---

## 1. Function signatures

All 12 standalone function exports preserve their Kanbris signatures exactly
(verified by Phase 9.2 import-site inventory).

| Function | Signature | Status | Notes |
|---|---|---|---|
| `getTaskLists()` | `() => Promise<GoogleTaskList[]>` | PRESERVED | |
| `getTaskList(id)` | `(id: string) => Promise<GoogleTaskList>` | PRESERVED | |
| `createTaskList(title)` | `(title: string) => Promise<GoogleTaskList>` | PRESERVED | Takes bare string, not `{ title }` |
| `renameTaskList(id, title)` | `(id, title) => Promise<GoogleTaskList>` | PRESERVED | Alias for update |
| `updateTaskList(id, { title })` | `(id, updates) => Promise<GoogleTaskList>` | PRESERVED | PUT (full replace) |
| `patchTaskList(id, { title })` | `(id, updates) => Promise<GoogleTaskList>` | PRESERVED | PATCH (partial) |
| `deleteTaskList(id)` | `(id) => Promise<void>` | PRESERVED | |
| `getTasks(listId, options?)` | overload: `(listId, options?)` and `(listId, maxResults?, pageToken?)` | PRESERVED | Both overloads preserved for backward compat |
| `createTask(listId, task)` | `(listId, task: Partial<GoogleTask>) => Promise<GoogleTask>` | PRESERVED | |
| `updateTask(listId, taskId, updates)` | `(listId, taskId, updates: Partial<GoogleTask>) => Promise<GoogleTask>` | PRESERVED | PATCH |
| `deleteTask(listId, taskId)` | `(listId, taskId) => Promise<void>` | PRESERVED | |
| `moveTask(listId, taskId, parent?, previousSibling?)` | `(listId, taskId, parent?, previousSibling?) => Promise<void>` | **INTENTIONAL CHANGE** | Original returned `Promise<void>`. Library returns `Promise<GoogleTask>` because it goes through `AuthenticatedFetchClient` which parses the response JSON. Same wire behavior, slightly different return type. |
| `clearCompletedTasks(listId)` | `(listId) => Promise<void>` | PRESERVED | |

## 2. HTTP behavior

| Behavior | Status | Notes |
|---|---|---|
| `BASE_URL = https://tasks.googleapis.com/tasks/v1` | PRESERVED | Hardcoded constant in each resource class. |
| `Authorization: Bearer <token>` header on every request | PRESERVED | Token obtained via `AuthProvider.getAccessToken()`. |
| `Content-Type: application/json` on every request | PRESERVED | |
| Task-list GET (`/users/@me/lists`) with 5-minute cache | PRESERVED | Cache key: `google_task_lists`. TTL: 300000ms. |
| Task-list cache invalidation on create/update/patch/delete/rename | PRESERVED | Uses `cache.clear('google_task_lists')`. |
| Task GET (`/lists/{id}/tasks`) with 2-minute cache | PRESERVED | Cache key includes filter params. TTL: 120000ms. |
| Task cache invalidation on create/update/delete/move/clearCompleted | PRESERVED | Uses `cache.clear('google_tasks_${listId}_*')`. |
| Default field mask for task-list query | PRESERVED | `DEFAULT_GET_TASKS_FIELDS` constant. |
| RFC 3339 date validation for date filters | PRESERVED | Silently skipped on invalid (logged via optional callback). |
| Default `showCompleted=true` and `showHidden=true` for task list | PRESERVED | |
| Optional `showDeleted`, `showAssigned` query params | PRESERVED | |
| Optional `updatedMin`, `dueMin/Max`, `completedMin/Max` query params | PRESERVED | |
| `moveTask` HTTP behavior | **INTENTIONAL CHANGE** | Original used raw `fetch()` with auth header only (no retry, no error mapping). Library uses `AuthenticatedFetchClient.fetch()` which adds 429 retry, error mapping to `RateLimitError` / `ApiError` / etc. Same wire request, much better error semantics. |
| `clearCompletedTasks` HTTP behavior | PRESERVED | POST to `/lists/{id}/clear` (note: original code omitted the `/tasks/` segment; this is a quirk of the Google API, preserved). |
| Task-list rename HTTP behavior | PRESERVED | PUT to `/lists/{id}` with `{ title }`. |

## 3. Error handling

| Behavior | Status | Notes |
|---|---|---|
| 401 → `AuthenticationFailedError` thrown | PRESERVED | Library version does NOT call `clearTokens()` on the consumer's auth provider — that stays in the Kanbris adapter (G2 from plan). |
| 403 → `PermissionDeniedError` (new class) | **INTENTIONAL CHANGE** | Original mapped to `SheetPermissionError` (a Sheets-specific class). Library uses a Task-appropriate `PermissionDeniedError` (H3 from plan). |
| 404 → `TaskNotFoundError` or `TaskListNotFoundError` based on context | **INTENTIONAL CHANGE** | Original used operation-string regex. Library uses `context.taskId` vs `context.taskListId` (cleaner, explicit). |
| 429 → `RateLimitError` with parsed `Retry-After` | PRESERVED | Library preserves the `retryAfter` ms value from `Retry-After` header. |
| 5xx → `ApiError(retryable: true)` | PRESERVED | |
| 4xx (other) → `ApiError(retryable: false)` | PRESERVED | |
| Network errors → wrapped as `GoogleTasksApiError(code: 'NETWORK_ERROR', retryable: true)` | **INTENTIONAL CHANGE** | Original used `GoogleTasksError` extending `SyncError`. Library uses plain `Error` subclass. Consumer (Kanbris adapter) translates to `SyncError` subclass in Phase 9.2. |
| `RateLimitError.retryAfter` field present | PRESERVED | |
| `isRetryableError(error)` helper | PRESERVED | Behavior is identical; library version recognizes `GoogleTasksApiError` (not `SyncError`). |
| Error factory (`createErrorFromResponse`) | **INTENTIONAL CHANGE** | Library version is Task-only — no Sheet branching. |

## 4. Caching

| Behavior | Status | Notes |
|---|---|---|
| In-memory `MemoryCache` with TTL | PRESERVED | Library's `MemoryCache` is a direct port. |
| `get/set/clear` contract | PRESERVED | Same API. |
| `ttlMs <= 0` → no expiration | PRESERVED | |
| Wildcard clear with `*` suffix | PRESERVED | First `*` is the wildcard boundary; literal-prefix match. |
| Per-instance isolation | ADDED (same effect) | Original used a singleton `performanceOptimizer` (shared global state). Library defaults to per-instance `MemoryCache` per `TasksApi`. Kanbris adapter wires the existing singleton via a `CacheProvider` wrapper — preserving original singleton behavior at the consumer level. |
| Cache key format | PRESERVED | Exact strings match: `google_task_lists`, `google_tasks_${listId}_${maxResults|all}_${pageToken|first}_${filterParams}`. |

## 5. Authentication

| Behavior | Status | Notes |
|---|---|---|
| Auth provider supplies access token | **INTENTIONAL CHANGE** | Original used a singleton `GoogleAuthService.getInstance()` with hardcoded OAuth flow. Library takes any `AuthProvider` implementation (single-method `getAccessToken(): Promise<string>`). Built-in providers for GIS / google-auth-library are deferred to v0.2. |
| `clearTokens()` on 401 | **INTENTIONAL CHANGE** | Original called `GoogleAuthService.clearTokens()` inside `makeAuthenticatedRequest`. Library does NOT call any consumer method — the consumer catches `AuthenticationFailedError` and clears their own credential cache. The Kanbris adapter (Phase 9.2) handles this translation. |

## 6. Rate limiting / retry

| Behavior | Status | Notes |
|---|---|---|
| 3 retries on 429 with exponential backoff | PRESERVED | `maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000`. |
| `Retry-After` header honored (delta-seconds and HTTP-date) | PRESERVED | |
| Jitter OFF by default | PRESERVED | Library exposes a `jitter` config option (default: false). |
| Network errors NOT retried | PRESERVED | Original behavior preserved. |
| Retry-After logged via `console.warn` | **INTENTIONAL CHANGE** | Original used `console.warn('[sync-rate-limit] 429 received | ...')`. Library does NOT log — keeps the library side-effect free. Consumers can attach their own logger via the future `rate-limit events` emitter (deferred to v0.2 per M2). |
| Event emitter for rate-limit | **DEFERRED** | Original had none. v0.2 plan adds `api.on('rate-limit', handler)` (M2 deferred). |

## 7. Type system

| Behavior | Status | Notes |
|---|---|---|
| `GoogleTask`, `GoogleTaskList`, etc. | PRESERVED | Identical field set. |
| `GoogleTaskList` UI variant (with `items?`) | NOT IN LIBRARY | Stays in Kanbris (`features/workspaces/types/workspace-config.ts`). |
| `TaskLink`, `AssignmentInfo` | PRESERVED | |
| `GetTasksOptions`, `GetTasksResult` | PRESERVED | Identical shapes. |
| `DEFAULT_GET_TASKS_FIELDS` constant | PRESERVED | Identical value. |
| `isGoogleTask` / `isGoogleTaskList` type guards | ADDED | New — original had no guards. Uses `kind` field matching. |
| `IGoogleTasksApi` DI interface | NOT IN LIBRARY | Kanbris-specific abstraction. Stays in Kanbris. |

## 8. What the library does NOT include (stays in Kanbris)

Per the Critic round + Phase 9 adapter plan:

- `GoogleAuthService` — OAuth2 token management (app-specific).
- `GoogleTasksSyncResult`, `ConflictResolution`, `SyncSession` — sync business logic.
- `GoogleTasksProvider` (`IDataProvider` impl) — sync orchestration.
- `validateTaskTitle`, `GOOGLE_TASKS_NOTES_LIMIT` — domain validation (per H2 from plan).
- `google-task.adapter.ts`, `google-sync-conversion.ts` — Kanbris model transformation.
- Sheet-specific error classes (`SheetNotFoundError`, `SheetPermissionError`).
- `SyncError`, `NetworkError`, `TokenExpiredError`, etc. — Kanbris UX error model.

These are translated by the Phase 9.2 Kanbris adapter (`google-tasks-kanbris-adapter.ts`) into `SyncError` subclasses preserving UX semantics.

---

## 9. Test parity

| Test | Original location | Library location | Notes |
|---|---|---|---|
| Error factory mapping | `tests/unit/google-tasks-api.test.ts` (partial) | `src/errors/index.test.ts` | Library has explicit coverage for every HTTP status. |
| 429 retry behavior | Implied via mock | `src/utils/fetch-client.test.ts` | Library has explicit tests with mocked `sleepFn`. |
| Cache TTL behavior | `tests/unit/performance-optimizer.test.ts` (in Kanbris) | `src/cache/memory-cache.test.ts` | Same behavior, same coverage. |
| Request contract (URL, method, body) | Implicit | `src/api/contract.test.ts` (MSW) | **ADDED** — MSW-based end-to-end verification. |
| Multi-step CRUD flow with cache invalidation | Not covered | `src/api/integration.test.ts` | **ADDED** — verifies cache chains. |

---

## Summary of intentional changes

1. **`moveTask` return type**: `Promise<void>` → `Promise<GoogleTask>` (JSON parse now happens).
2. **`moveTask` HTTP path**: raw `fetch()` → `AuthenticatedFetchClient.fetch()` (gains retry + error mapping).
3. **403 error class**: `SheetPermissionError` → `PermissionDeniedError` (Task-appropriate).
4. **404 disambiguation**: operation-string regex → explicit `context.taskId` / `context.taskListId`.
5. **Network error type**: `GoogleTasksError` (extending `SyncError`) → `GoogleTasksApiError` (plain `Error`).
6. **Auth provider**: singleton `GoogleAuthService` → injected `AuthProvider`.
7. **Token clearing on 401**: automatic in fetch-client → consumer responsibility (Kanbris adapter handles).
8. **Retry-After logging**: `console.warn` → silent (consumer adds own logger).
9. **Cache instances**: shared singleton `performanceOptimizer` → per-instance `MemoryCache` (Kanbris adapter wraps the singleton for backward compat).
10. **Type guards**: not present → added (`isGoogleTask`, `isGoogleTaskList`).
11. **MSW contract tests**: not present → added.

All changes preserve observable HTTP behavior. The only externally visible
change is `moveTask`'s return type — Kanbris call sites that don't use the
return value are unaffected. Call sites that DID use `void` semantics can
discard the return value with a single-line change in Phase 9.2.
