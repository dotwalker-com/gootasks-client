import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RATE_LIMIT_CONFIG,
  calculateBackoffWithJitter,
  parseRetryAfterHeader,
} from './rate-limiter';

describe('calculateBackoffWithJitter', () => {
  it('grows exponentially with attempt number', () => {
    expect(calculateBackoffWithJitter(1, { baseDelay: 1000, maxDelay: 30000, jitter: false })).toBe(1000);
    expect(calculateBackoffWithJitter(2, { baseDelay: 1000, maxDelay: 30000, jitter: false })).toBe(2000);
    expect(calculateBackoffWithJitter(3, { baseDelay: 1000, maxDelay: 30000, jitter: false })).toBe(4000);
    expect(calculateBackoffWithJitter(4, { baseDelay: 1000, maxDelay: 30000, jitter: false })).toBe(8000);
  });

  it('caps at maxDelay', () => {
    expect(calculateBackoffWithJitter(20, { baseDelay: 1000, maxDelay: 30000, jitter: false })).toBe(30000);
  });

  it('produces deterministic results when jitter is false', () => {
    const opts = { baseDelay: 1000, maxDelay: 30000, jitter: false };
    for (let i = 0; i < 10; i++) {
      expect(calculateBackoffWithJitter(3, opts)).toBe(4000);
    }
  });

  it('produces values within ±25% when jitter is true', () => {
    const opts = { baseDelay: 1000, maxDelay: 30000, jitter: true };
    for (let i = 0; i < 100; i++) {
      const result = calculateBackoffWithJitter(3, opts);
      // Expected: 4000 ± 25% = [3000, 5000]
      expect(result).toBeGreaterThanOrEqual(3000);
      expect(result).toBeLessThanOrEqual(5000);
    }
  });

  it('never returns negative values even with jitter', () => {
    const opts = { baseDelay: 1, maxDelay: 1, jitter: true };
    for (let i = 0; i < 100; i++) {
      expect(calculateBackoffWithJitter(1, opts)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('parseRetryAfterHeader', () => {
  it('parses delta-seconds as milliseconds', () => {
    expect(parseRetryAfterHeader('120')).toBe(120_000);
    expect(parseRetryAfterHeader('0')).toBe(0);
    expect(parseRetryAfterHeader('1')).toBe(1000);
  });

  it('trims whitespace around the value', () => {
    expect(parseRetryAfterHeader('  120  ')).toBe(120_000);
  });

  it('parses HTTP-date into milliseconds-from-now', () => {
    const future = new Date(Date.now() + 60_000);
    const httpDate = future.toUTCString();
    const result = parseRetryAfterHeader(httpDate);
    expect(result).not.toBeNull();
    expect(result!).toBeGreaterThan(50_000);
    expect(result!).toBeLessThanOrEqual(60_000);
  });

  it('returns null for HTTP-date in the past', () => {
    const past = new Date(Date.now() - 60_000);
    expect(parseRetryAfterHeader(past.toUTCString())).toBeNull();
  });

  it('returns null for null, undefined, and empty string', () => {
    expect(parseRetryAfterHeader(null)).toBeNull();
    expect(parseRetryAfterHeader(undefined)).toBeNull();
    expect(parseRetryAfterHeader('')).toBeNull();
  });

  it('returns null for unparseable values', () => {
    expect(parseRetryAfterHeader('not a number or date')).toBeNull();
    expect(parseRetryAfterHeader('abc123')).toBeNull();
  });
});

describe('DEFAULT_RATE_LIMIT_CONFIG', () => {
  it('has the documented defaults', () => {
    expect(DEFAULT_RATE_LIMIT_CONFIG).toEqual({
      maxRetries: 3,
      baseDelayMs: 1000,
      maxDelayMs: 30000,
      jitter: false,
    });
  });
});
