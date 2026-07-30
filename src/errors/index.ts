/**
 * Error hierarchy for the Google Tasks API client.
 *
 * All errors extend a common base (`GoogleTasksApiError`) which extends the
 * native `Error`. Each carries:
 *   - `code`: stable string identifier (e.g. `"RATE_LIMIT"`)
 *   - `retryable`: hint for consumers' retry logic
 *   - `statusCode`: HTTP status from Google's API (when applicable)
 *   - `context`: arbitrary metadata for debugging/logging
 *
 * The hierarchy is **library-internal**: it deliberately does NOT carry
 * application-specific UX fields like `severity` or `userFriendly`. Consumers
 * (e.g. Kanbris) translate these errors into their own domain error model.
 *
 * Kanbris-specific concerns that are NOT modeled here:
 *   - Sheets errors (`SheetNotFoundError`, `SheetPermissionError`)
 *   - Conflict resolution errors (`ConflictResolutionError`)
 *   - Data corruption errors (`DataCorruptionError`)
 *   - App-level auth errors (`AuthenticationRequiredError`, `TokenExpiredError`)
 *
 * The factory `createErrorFromResponse` is Task-specific — it does not branch
 * on resource type by string-matching the operation; instead it inspects the
 * `context.taskId` / `context.taskListId` fields passed by the caller.
 */

// =============================================================================
// Base
// =============================================================================

/**
 * Base class for all errors raised by the Google Tasks API client.
 *
 * Extends the native `Error`. Subclasses set `name`, `code`, `retryable`,
 * `statusCode`, and `context` per HTTP scenario.
 */
export class GoogleTasksApiError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly statusCode: number | undefined;
  readonly context: Record<string, unknown> | undefined;

  constructor(
    message: string,
    code: string,
    retryable: boolean,
    statusCode?: number,
    context?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'GoogleTasksApiError';
    this.code = code;
    this.retryable = retryable;
    this.statusCode = statusCode;
    this.context = context;
    // Restore prototype chain — required when targeting ES5 transpilers.
    // Safe no-op for ES2022 native.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// =============================================================================
// Authentication & permission
// =============================================================================

/**
 * Authentication failure (HTTP 401). The access token is invalid, expired,
 * or revoked. Consumers should refresh credentials before retrying.
 */
export class AuthenticationFailedError extends GoogleTasksApiError {
  constructor(operation: string, context?: Record<string, unknown>) {
    super(
      `Authentication failed during ${operation}`,
      'AUTH_FAILED',
      false,
      401,
      context
    );
    this.name = 'AuthenticationFailedError';
  }
}

/**
 * Permission denied (HTTP 403). The authenticated user lacks access to the
 * requested resource. Not retryable without changing credentials or scopes.
 */
export class PermissionDeniedError extends GoogleTasksApiError {
  constructor(operation: string, context?: Record<string, unknown>) {
    super(
      `Permission denied during ${operation}`,
      'PERMISSION_DENIED',
      false,
      403,
      context
    );
    this.name = 'PermissionDeniedError';
  }
}

// =============================================================================
// Not found
// =============================================================================

/**
 * A specific task was not found (HTTP 404). May indicate the task was
 * deleted remotely or the ID is wrong.
 */
export class TaskNotFoundError extends GoogleTasksApiError {
  constructor(taskId: string, context?: Record<string, unknown>) {
    super(`Task "${taskId}" not found`, 'TASK_NOT_FOUND', false, 404, {
      ...context,
      taskId,
    });
    this.name = 'TaskNotFoundError';
  }
}

/**
 * A specific task list was not found (HTTP 404). May indicate the list was
 * deleted remotely or the ID is wrong.
 */
export class TaskListNotFoundError extends GoogleTasksApiError {
  constructor(taskListId: string, context?: Record<string, unknown>) {
    super(`Task list "${taskListId}" not found`, 'TASK_LIST_NOT_FOUND', false, 404, {
      ...context,
      taskListId,
    });
    this.name = 'TaskListNotFoundError';
  }
}

// =============================================================================
// Rate limiting
// =============================================================================

/**
 * Rate limit exceeded (HTTP 429). The client exhausted its quota.
 *
 * `retryAfter` carries the value parsed from Google's `Retry-After` header
 * (in milliseconds), if present. Consumers may respect this delay before
 * retrying, or use the value in UI feedback ("retry in X seconds").
 */
export class RateLimitError extends GoogleTasksApiError {
  readonly retryAfter: number | undefined;

  constructor(operation: string, retryAfter?: number, context?: Record<string, unknown>) {
    super(
      `Rate limit exceeded during ${operation}`,
      'RATE_LIMIT',
      true,
      429,
      { ...context, retryAfter }
    );
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

// =============================================================================
// Generic API errors
// =============================================================================

/**
 * Generic Google API error for HTTP statuses not covered by a specific subclass.
 *
 * Used for:
 *   - 5xx server errors (always retryable)
 *   - 4xx client errors not covered by a specific subclass
 *   - 4xx errors where the caller didn't supply enough context to disambiguate
 */
export class ApiError extends GoogleTasksApiError {
  constructor(
    operation: string,
    statusCode: number,
    statusText: string,
    retryable: boolean,
    context?: Record<string, unknown>
  ) {
    super(
      `API error during ${operation}: ${statusCode} ${statusText}`,
      `API_ERROR_${statusCode}`,
      retryable,
      statusCode,
      context
    );
    this.name = 'ApiError';
  }
}

// =============================================================================
// Factory + helpers
// =============================================================================

/**
 * Context passed to `createErrorFromResponse`.
 *
 * Carries identifying IDs so the factory can return a more specific error
 * (e.g. `TaskNotFoundError` instead of a generic 404). Any other fields are
 * preserved on the resulting error's `context`.
 */
export interface CreateErrorContext extends Record<string, unknown> {
  taskId?: string;
  taskListId?: string;
  retryAfter?: number;
}

/**
 * Build a `GoogleTasksApiError` (or subclass) from a `Response` object.
 *
 * Mapping:
 *   - 401 → `AuthenticationFailedError`
 *   - 403 → `PermissionDeniedError`
 *   - 404 → `TaskNotFoundError` / `TaskListNotFoundError` (based on context) /
 *           generic `ApiError` (no resource context)
 *   - 429 → `RateLimitError` (with `retryAfter` from context if present)
 *   - 500, 502, 503, 504 → `ApiError` (retryable: true)
 *   - other → `ApiError` (retryable: true for 5xx, false otherwise)
 *
 * @param response - The `Response` object from a `fetch` call.
 * @param operation - Human-readable description of the operation, e.g. `"GET /lists/abc/tasks"`.
 * @param context - Optional context with `taskId` / `taskListId` / `retryAfter` for disambiguation.
 */
export function createErrorFromResponse(
  response: Response,
  operation: string,
  context?: CreateErrorContext
): GoogleTasksApiError {
  const { status, statusText } = response;

  switch (status) {
    case 401:
      return new AuthenticationFailedError(operation, context);

    case 403:
      return new PermissionDeniedError(operation, context);

    case 404: {
      if (context?.taskId !== undefined) {
        return new TaskNotFoundError(context.taskId, context);
      }
      if (context?.taskListId !== undefined) {
        return new TaskListNotFoundError(context.taskListId, context);
      }
      return new ApiError(operation, status, statusText, false, context);
    }

    case 429:
      return new RateLimitError(
        operation,
        typeof context?.retryAfter === 'number' ? context.retryAfter : undefined,
        context
      );

    case 500:
    case 502:
    case 503:
    case 504:
      return new ApiError(operation, status, statusText, true, context);

    default:
      return new ApiError(operation, status, statusText, status >= 500, context);
  }
}

/**
 * Returns `true` if the error indicates a retryable failure.
 *
 * Checks for:
 *   - `GoogleTasksApiError` instances: defers to `error.retryable`.
 *   - `TypeError` with a `"fetch"` message: treated as a network error (retryable).
 *   - Anything else: returns `false`.
 */
export function isRetryableError(error: unknown): boolean {
  if (error instanceof GoogleTasksApiError) {
    return error.retryable;
  }

  if (error instanceof TypeError) {
    // fetch() rejects with TypeError on network failures.
    return error.message.includes('fetch');
  }

  return false;
}
