import { describe, expect, it } from 'vitest';
import {
  ApiError,
  AuthenticationFailedError,
  GoogleTasksApiError,
  PermissionDeniedError,
  RateLimitError,
  TaskListNotFoundError,
  TaskNotFoundError,
  createErrorFromResponse,
  isRetryableError,
} from './index';

/**
 * Helper: build a minimal Response-like object for `createErrorFromResponse`.
 * Cast to `Response` since the factory only reads `status` and `statusText`.
 */
function mockResponse(status: number, statusText = ''): Response {
  return { status, statusText } as unknown as Response;
}

// =============================================================================
// Individual error classes
// =============================================================================

describe('GoogleTasksApiError (base)', () => {
  it('preserves message and stack trace', () => {
    const err = new GoogleTasksApiError('boom', 'BOOM', false);
    expect(err.message).toBe('boom');
    expect(err.stack).toBeDefined();
  });

  it('exposes code, retryable, statusCode, context', () => {
    const err = new GoogleTasksApiError('m', 'CODE', true, 503, { x: 1 });
    expect(err.code).toBe('CODE');
    expect(err.retryable).toBe(true);
    expect(err.statusCode).toBe(503);
    expect(err.context).toEqual({ x: 1 });
  });

  it('sets name to "GoogleTasksApiError"', () => {
    expect(new GoogleTasksApiError('m', 'X', false).name).toBe('GoogleTasksApiError');
  });
});

describe('AuthenticationFailedError', () => {
  it('is a GoogleTasksApiError', () => {
    const err = new AuthenticationFailedError('GET /lists');
    expect(err).toBeInstanceOf(GoogleTasksApiError);
    expect(err).toBeInstanceOf(AuthenticationFailedError);
    expect(err.name).toBe('AuthenticationFailedError');
  });

  it('has code AUTH_FAILED, statusCode 401, retryable false', () => {
    const err = new AuthenticationFailedError('GET /lists');
    expect(err.code).toBe('AUTH_FAILED');
    expect(err.statusCode).toBe(401);
    expect(err.retryable).toBe(false);
  });

  it('includes operation in the message', () => {
    expect(new AuthenticationFailedError('GET /lists/abc').message).toContain('GET /lists/abc');
  });
});

describe('PermissionDeniedError', () => {
  it('is a GoogleTasksApiError', () => {
    const err = new PermissionDeniedError('GET /lists/abc');
    expect(err).toBeInstanceOf(GoogleTasksApiError);
    expect(err.name).toBe('PermissionDeniedError');
  });

  it('has code PERMISSION_DENIED, statusCode 403, retryable false', () => {
    const err = new PermissionDeniedError('GET /lists/abc');
    expect(err.code).toBe('PERMISSION_DENIED');
    expect(err.statusCode).toBe(403);
    expect(err.retryable).toBe(false);
  });
});

describe('TaskNotFoundError', () => {
  it('sets taskId in context and message', () => {
    const err = new TaskNotFoundError('task-123');
    expect(err).toBeInstanceOf(GoogleTasksApiError);
    expect(err.name).toBe('TaskNotFoundError');
    expect(err.code).toBe('TASK_NOT_FOUND');
    expect(err.statusCode).toBe(404);
    expect(err.retryable).toBe(false);
    expect(err.context?.taskId).toBe('task-123');
    expect(err.message).toContain('task-123');
  });

  it('preserves additional context fields', () => {
    const err = new TaskNotFoundError('task-1', { taskListId: 'list-1' });
    expect(err.context).toEqual({ taskListId: 'list-1', taskId: 'task-1' });
  });
});

describe('TaskListNotFoundError', () => {
  it('sets taskListId in context and message', () => {
    const err = new TaskListNotFoundError('list-abc');
    expect(err).toBeInstanceOf(GoogleTasksApiError);
    expect(err.name).toBe('TaskListNotFoundError');
    expect(err.code).toBe('TASK_LIST_NOT_FOUND');
    expect(err.statusCode).toBe(404);
    expect(err.retryable).toBe(false);
    expect(err.context?.taskListId).toBe('list-abc');
    expect(err.message).toContain('list-abc');
  });
});

describe('RateLimitError', () => {
  it('is retryable with statusCode 429', () => {
    const err = new RateLimitError('GET /lists/abc/tasks');
    expect(err).toBeInstanceOf(GoogleTasksApiError);
    expect(err.name).toBe('RateLimitError');
    expect(err.code).toBe('RATE_LIMIT');
    expect(err.statusCode).toBe(429);
    expect(err.retryable).toBe(true);
  });

  it('preserves retryAfter when provided', () => {
    const err = new RateLimitError('GET /x', 5000);
    expect(err.retryAfter).toBe(5000);
    expect(err.context?.retryAfter).toBe(5000);
  });

  it('retryAfter is undefined when not provided', () => {
    const err = new RateLimitError('GET /x');
    expect(err.retryAfter).toBeUndefined();
  });
});

describe('ApiError', () => {
  it('uses status code in code and message', () => {
    const err = new ApiError('PATCH /tasks/x', 500, 'Internal Server Error', true);
    expect(err.name).toBe('ApiError');
    expect(err.code).toBe('API_ERROR_500');
    expect(err.statusCode).toBe(500);
    expect(err.retryable).toBe(true);
    expect(err.message).toContain('500');
    expect(err.message).toContain('Internal Server Error');
  });

  it('passes through retryable flag', () => {
    expect(new ApiError('op', 400, 'Bad Request', false).retryable).toBe(false);
    expect(new ApiError('op', 503, 'Service Unavailable', true).retryable).toBe(true);
  });
});

// =============================================================================
// createErrorFromResponse factory
// =============================================================================

describe('createErrorFromResponse', () => {
  describe('401', () => {
    it('returns AuthenticationFailedError', () => {
      const err = createErrorFromResponse(mockResponse(401), 'GET /x');
      expect(err).toBeInstanceOf(AuthenticationFailedError);
      expect(err.statusCode).toBe(401);
    });
  });

  describe('403', () => {
    it('returns PermissionDeniedError', () => {
      const err = createErrorFromResponse(mockResponse(403), 'GET /x');
      expect(err).toBeInstanceOf(PermissionDeniedError);
      expect(err.statusCode).toBe(403);
    });
  });

  describe('404', () => {
    it('returns TaskNotFoundError when context.taskId is set', () => {
      const err = createErrorFromResponse(mockResponse(404), 'GET /x', { taskId: 't1' });
      expect(err).toBeInstanceOf(TaskNotFoundError);
      expect(err.context?.taskId).toBe('t1');
    });

    it('returns TaskListNotFoundError when context.taskListId is set', () => {
      const err = createErrorFromResponse(mockResponse(404), 'GET /x', { taskListId: 'l1' });
      expect(err).toBeInstanceOf(TaskListNotFoundError);
      expect(err.context?.taskListId).toBe('l1');
    });

    it('prefers taskId over taskListId when both are set', () => {
      // Documented behavior: taskId wins because it's the more specific signal.
      const err = createErrorFromResponse(mockResponse(404), 'GET /x', {
        taskId: 't1',
        taskListId: 'l1',
      });
      expect(err).toBeInstanceOf(TaskNotFoundError);
    });

    it('returns generic ApiError when neither taskId nor taskListId is in context', () => {
      const err = createErrorFromResponse(mockResponse(404), 'GET /x', { other: 'x' });
      expect(err).toBeInstanceOf(ApiError);
      expect(err.code).toBe('API_ERROR_404');
      expect(err.retryable).toBe(false);
    });

    it('returns generic ApiError when context is undefined', () => {
      const err = createErrorFromResponse(mockResponse(404), 'GET /x');
      expect(err).toBeInstanceOf(ApiError);
      expect(err.statusCode).toBe(404);
    });
  });

  describe('429', () => {
    it('returns RateLimitError', () => {
      const err = createErrorFromResponse(mockResponse(429), 'GET /x');
      expect(err).toBeInstanceOf(RateLimitError);
      expect(err.statusCode).toBe(429);
      expect(err.retryable).toBe(true);
    });

    it('preserves retryAfter from context', () => {
      const err = createErrorFromResponse(mockResponse(429), 'GET /x', { retryAfter: 2000 });
      expect(err).toBeInstanceOf(RateLimitError);
      expect((err as RateLimitError).retryAfter).toBe(2000);
    });

    it('ignores retryAfter when it is not a number', () => {
      // Bypass the typed `retryAfter?: number` to simulate a malformed context.
      const err = createErrorFromResponse(mockResponse(429), 'GET /x', {
        retryAfter: 'soon',
      } as unknown as Parameters<typeof createErrorFromResponse>[2]);
      expect((err as RateLimitError).retryAfter).toBeUndefined();
    });
  });

  describe('5xx server errors', () => {
    for (const status of [500, 502, 503, 504]) {
      it(`${status} → ApiError (retryable: true)`, () => {
        const err = createErrorFromResponse(mockResponse(status, 'Server Error'), 'GET /x');
        expect(err).toBeInstanceOf(ApiError);
        expect(err.statusCode).toBe(status);
        expect(err.retryable).toBe(true);
        expect(err.code).toBe(`API_ERROR_${status}`);
      });
    }
  });

  describe('other statuses', () => {
    it('400 → ApiError, not retryable', () => {
      const err = createErrorFromResponse(mockResponse(400, 'Bad Request'), 'GET /x');
      expect(err).toBeInstanceOf(ApiError);
      expect(err.retryable).toBe(false);
    });

    it('503 → ApiError, retryable (covered above)', () => {
      const err = createErrorFromResponse(mockResponse(503, 'Service Unavailable'), 'GET /x');
      expect(err.retryable).toBe(true);
    });
  });
});

// =============================================================================
// isRetryableError
// =============================================================================

describe('isRetryableError', () => {
  it('returns true for retryable GoogleTasksApiError', () => {
    expect(isRetryableError(new RateLimitError('op'))).toBe(true);
    expect(isRetryableError(new ApiError('op', 500, 'Server Error', true))).toBe(true);
  });

  it('returns false for non-retryable GoogleTasksApiError', () => {
    expect(isRetryableError(new AuthenticationFailedError('op'))).toBe(false);
    expect(isRetryableError(new TaskNotFoundError('t1'))).toBe(false);
  });

  it('returns true for fetch TypeError (network failure)', () => {
    expect(isRetryableError(new TypeError('fetch failed'))).toBe(true);
  });

  it('returns false for non-fetch TypeError', () => {
    expect(isRetryableError(new TypeError('something else'))).toBe(false);
  });

  it('returns false for plain Error', () => {
    expect(isRetryableError(new Error('boom'))).toBe(false);
  });

  it('returns false for non-Error values', () => {
    expect(isRetryableError('boom')).toBe(false);
    expect(isRetryableError(null)).toBe(false);
    expect(isRetryableError(undefined)).toBe(false);
    expect(isRetryableError({ message: 'fake' })).toBe(false);
  });
});
