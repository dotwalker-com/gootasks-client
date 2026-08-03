/**
 * Authenticated fetch wrapper with rate-limit retry.
 *
 * Wraps the global `fetch` with:
 *   - Bearer-token authentication via an injected `AuthProvider`.
 *   - Exponential backoff for HTTP 429 responses (with `Retry-After` honored).
 *   - Error mapping via `createErrorFromResponse` for non-2xx responses.
 *
 * Token-clearing on 401 is NOT done by the library — consumers are responsible
 * for catching `AuthenticationFailedError` and clearing their own credential
 * cache (see Kanbris adapter in Phase 9.2).
 */

import type { AuthProvider } from '../auth/auth-provider.js';
import {
  type CreateErrorContext,
  GoogleTasksApiError,
  createErrorFromResponse,
} from '../errors/index.js';
import {
  DEFAULT_RATE_LIMIT_CONFIG,
  type RateLimitConfig,
  calculateBackoffWithJitter,
  parseRetryAfterHeader,
} from './rate-limiter.js';
import { sleep } from './sleep.js';

export interface AuthenticatedFetchClientOptions {
  /** Auth provider that supplies the Bearer token. */
  auth: AuthProvider;
  /** Rate-limit configuration (defaults to `DEFAULT_RATE_LIMIT_CONFIG`). */
  config?: Partial<RateLimitConfig>;
  /**
   * Sleep function used between retries. Override in tests to avoid real waits.
   * Defaults to the global `sleep` utility.
   */
  sleepFn?: (ms: number) => Promise<void>;
  /**
   * Underlying fetch implementation. Override in tests to inject a mock.
   * Defaults to `globalThis.fetch`.
   */
  fetchFn?: typeof globalThis.fetch;
}

/**
 * Build a short, human-readable description of the HTTP operation.
 * Used as the `operation` field in error messages and contexts.
 */
function describeOperation(url: string, method: string | undefined): string {
  return `${method ?? 'GET'} ${url}`;
}

/**
 * Build the context object passed to `createErrorFromResponse`.
 */
function buildErrorContext(
  url: string,
  options: RequestInit,
  response: Response
): CreateErrorContext {
  const ctx: CreateErrorContext = { url };
  const method = options.method ?? 'GET';
  (ctx as Record<string, unknown>).method = method;
  (ctx as Record<string, unknown>).statusText = response.statusText;
  return ctx;
}

export class AuthenticatedFetchClient {
  private readonly auth: AuthProvider;
  private readonly config: RateLimitConfig;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly fetchFn: typeof globalThis.fetch;

  constructor(opts: AuthenticatedFetchClientOptions) {
    this.auth = opts.auth;
    this.config = { ...DEFAULT_RATE_LIMIT_CONFIG, ...opts.config };
    this.sleepFn = opts.sleepFn ?? sleep;
    this.fetchFn = opts.fetchFn ?? ((globalThis.fetch as typeof globalThis.fetch).bind(globalThis));
  }

  /**
   * Issue an authenticated HTTP request.
   *
   * - Adds `Authorization: Bearer <token>` and `Content-Type: application/json`
   *   headers (consumer can override via `options.headers`).
   * - Retries on HTTP 429 with `Retry-After` honoring or exponential backoff.
   * - Throws a `GoogleTasksApiError` subclass on any non-2xx response.
   * - Wraps network errors (fetch `TypeError`) as `GoogleTasksApiError`
   *   with `code: "NETWORK_ERROR"`.
   */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const config = this.config;
    const operation = describeOperation(url, options.method);

    for (let attempt = 1; attempt <= config.maxRetries + 1; attempt++) {
      let response: Response;
      try {
        const accessToken = await this.auth.getAccessToken();
        response = await this.fetchFn(url, {
          ...options,
          headers: {
            ...options.headers,
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        });
      } catch (err) {
        // Network errors: fetch() rejects with TypeError. Retry with backoff.
        if (err instanceof TypeError && err.message.includes('fetch')) {
          if (attempt <= config.maxRetries) {
            const backoffMs = calculateBackoffWithJitter(attempt, {
              baseDelay: config.baseDelayMs,
              maxDelay: config.maxDelayMs,
              jitter: config.jitter,
            });
            await this.sleepFn(backoffMs);
            continue;
          }
          // Retries exhausted — surface as a retryable network error.
          throw new GoogleTasksApiError(
            `Network error during ${operation}: ${err.message}`,
            'NETWORK_ERROR',
            true,
            undefined,
            { url, originalError: err.message }
          );
        }
        // Unknown error from fetch (rare) — throw immediately without retry.
        throw new GoogleTasksApiError(
          `Unexpected error during ${operation}: ${err instanceof Error ? err.message : String(err)}`,
          'UNKNOWN_ERROR',
          false,
          undefined,
          { url, originalError: err instanceof Error ? err.message : String(err) }
        );
      }

      // Handle 429 Rate Limit with retry
      if (response.status === 429) {
        const retryAfterHeader = response.headers.get('Retry-After');
        const parsedRetryAfter = parseRetryAfterHeader(retryAfterHeader);
        const retryAfterMs =
          parsedRetryAfter ??
          calculateBackoffWithJitter(attempt, {
            baseDelay: config.baseDelayMs,
            maxDelay: config.maxDelayMs,
            jitter: config.jitter,
          });

        if (attempt <= config.maxRetries) {
          await this.sleepFn(retryAfterMs);
          continue;
        }

        // Retries exhausted — surface as RateLimitError with parsed delay.
        const ctx = buildErrorContext(url, options, response);
        if (parsedRetryAfter !== null) {
          ctx.retryAfter = parsedRetryAfter;
        }
        throw createErrorFromResponse(response, operation, ctx);
      }

      // Non-2xx (non-429) — surface immediately via error factory.
      if (!response.ok) {
        throw createErrorFromResponse(response, operation, buildErrorContext(url, options, response));
      }

      return response;
    }

    // Unreachable: the loop always either returns, throws, or continues.
    throw new GoogleTasksApiError(
      `Unexpected: rate-limit retry loop exited without result for ${operation}`,
      'UNKNOWN_ERROR',
      false,
      undefined,
      { url }
    );
  }

  // ===========================================================================
  // Convenience helpers — used by Phase 6 API classes.
  // ===========================================================================

  /** GET request, parsed as JSON. */
  async getJson<T>(url: string): Promise<T> {
    const res = await this.fetch(url, { method: 'GET' });
    return (await res.json()) as T;
  }

  /** POST request with JSON body. */
  async postJson<T>(url: string, body: unknown): Promise<T> {
    const res = await this.fetch(url, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  }

  /** PUT request with JSON body. */
  async putJson<T>(url: string, body: unknown): Promise<T> {
    const res = await this.fetch(url, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  }

  /** PATCH request with JSON body. */
  async patchJson<T>(url: string, body: unknown): Promise<T> {
    const res = await this.fetch(url, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  }

  /** DELETE request — returns void on success. */
  async delete(url: string): Promise<void> {
    await this.fetch(url, { method: 'DELETE' });
  }
}
