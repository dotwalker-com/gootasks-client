/**
 * Rate-limit backoff and `Retry-After` parsing.
 *
 * Used by the authenticated fetch-client to compute how long to wait before
 * retrying a 429 response.
 */

// =============================================================================
// Exponential backoff
// =============================================================================

export interface BackoffOptions {
  /** Base delay in milliseconds. First retry waits ~`baseDelay` ms. */
  baseDelay: number;
  /** Cap on the computed delay. */
  maxDelay: number;
  /** Whether to add ±25% random jitter (recommended for distributed systems). */
  jitter: boolean;
}

/**
 * Compute the delay (in ms) before the next retry attempt.
 *
 * The delay grows exponentially: `baseDelay * 2^(attempt - 1)`, capped at
 * `maxDelay`. When `jitter: true`, the result is perturbed by ±25% to avoid
 * thundering-herd retries when many clients are throttled simultaneously.
 *
 * @param attempt - 1-based retry attempt number (first retry = 1).
 * @param opts - Backoff configuration.
 */
export function calculateBackoffWithJitter(attempt: number, opts: BackoffOptions): number {
  const exp = Math.min(opts.baseDelay * 2 ** (attempt - 1), opts.maxDelay);
  if (!opts.jitter) {
    return exp;
  }
  // ±25% jitter
  const jitterDelta = exp * 0.25 * (Math.random() * 2 - 1);
  return Math.max(0, Math.floor(exp + jitterDelta));
}

// =============================================================================
// Retry-After parsing
// =============================================================================

/**
 * Parse the value of an HTTP `Retry-After` header.
 *
 * Per RFC 7231 §7.1.3, the header can be either:
 *   - A delta-seconds integer (e.g. `"120"` → wait 120 seconds).
 *   - An HTTP-date (e.g. `"Wed, 21 Oct 2015 07:28:00 GMT"` → wait until that instant).
 *
 * @param value - The header value, or `null`/`undefined` if absent.
 * @returns Delay in milliseconds, or `null` if the value cannot be parsed.
 */
export function parseRetryAfterHeader(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  // Try parsing as delta-seconds first (most common format).
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = parseInt(trimmed, 10);
    return seconds * 1000;
  }

  // Try parsing as HTTP-date.
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const delayMs = parsed - Date.now();
    return delayMs > 0 ? delayMs : null;
  }

  return null;
}

// =============================================================================
// Rate-limit configuration
// =============================================================================

/**
 * Configuration for the 429 retry behavior of the authenticated fetch-client.
 */
export interface RateLimitConfig {
  /** Maximum number of retry attempts for 429 responses (default: 3). */
  maxRetries: number;
  /** Base delay in ms for exponential backoff (default: 1000). */
  baseDelayMs: number;
  /** Maximum delay cap in ms (default: 30000). */
  maxDelayMs: number;
  /** Whether to add jitter to the backoff (default: false). */
  jitter: boolean;
}

/**
 * Default rate-limit configuration. Used when a consumer does not pass
 * their own `RateLimitConfig` to the fetch-client.
 */
export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  jitter: false,
};
