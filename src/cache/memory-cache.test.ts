import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryCache } from './memory-cache';

// =============================================================================
// Basic set / get
// =============================================================================

describe('MemoryCache — basic set / get', () => {
  it('returns undefined for missing keys', () => {
    const cache = new MemoryCache();
    expect(cache.get('missing')).toBeUndefined();
  });

  it('returns the stored value', () => {
    const cache = new MemoryCache();
    cache.set('key', 'value', 60_000);
    expect(cache.get('key')).toBe('value');
  });

  it('preserves complex types', () => {
    const cache = new MemoryCache();
    const value = { items: [1, 2, 3], meta: { x: 'y' } };
    cache.set('key', value, 60_000);
    expect(cache.get('key')).toEqual(value);
  });

  it('overwrites an existing key', () => {
    const cache = new MemoryCache();
    cache.set('key', 'first', 60_000);
    cache.set('key', 'second', 60_000);
    expect(cache.get('key')).toBe('second');
  });

  it('keeps different keys isolated', () => {
    const cache = new MemoryCache();
    cache.set('a', 1, 60_000);
    cache.set('b', 2, 60_000);
    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBe(2);
  });
});

// =============================================================================
// TTL semantics
// =============================================================================

describe('MemoryCache — TTL', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('expires entries after ttlMs', () => {
    const cache = new MemoryCache();
    cache.set('key', 'value', 1000);

    expect(cache.get('key')).toBe('value');
    vi.advanceTimersByTime(999);
    expect(cache.get('key')).toBe('value');
    vi.advanceTimersByTime(1);
    expect(cache.get('key')).toBeUndefined();
  });

  it('expires exactly at the boundary', () => {
    const cache = new MemoryCache();
    cache.set('key', 'value', 1000);

    vi.advanceTimersByTime(1000);
    // At the boundary Date.now() === expiresAt → expired (>= comparison).
    expect(cache.get('key')).toBeUndefined();
  });

  it('ttlMs = 0 stores indefinitely (no expiration)', () => {
    const cache = new MemoryCache();
    cache.set('key', 'value', 0);

    vi.advanceTimersByTime(10 * 365 * 24 * 60 * 60 * 1000); // 10 years
    expect(cache.get('key')).toBe('value');
  });

  it('ttlMs < 0 stores indefinitely (no expiration)', () => {
    const cache = new MemoryCache();
    cache.set('key', 'value', -1);

    vi.advanceTimersByTime(10 * 365 * 24 * 60 * 60 * 1000);
    expect(cache.get('key')).toBe('value');
  });

  it('lazy eviction: expired entries are removed on get', () => {
    const cache = new MemoryCache();
    cache.set('key', 'value', 100);
    vi.advanceTimersByTime(200);

    // size() also evicts (for an accurate count); entries are gone before get().
    expect(cache.size()).toBe(0);
    expect(cache.get('key')).toBeUndefined();
  });
});

// =============================================================================
// clear() semantics
// =============================================================================

describe('MemoryCache — clear()', () => {
  it('with no argument clears everything', () => {
    const cache = new MemoryCache();
    cache.set('a', 1, 60_000);
    cache.set('b', 2, 60_000);
    cache.set('c', 3, 60_000);

    cache.clear();

    expect(cache.size()).toBe(0);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBeUndefined();
  });

  describe('wildcard pattern', () => {
    it('"foo*" clears all keys starting with "foo"', () => {
      const cache = new MemoryCache();
      cache.set('foo/a', 1, 60_000);
      cache.set('foo/b', 2, 60_000);
      cache.set('bar/c', 3, 60_000);

      cache.clear('foo*');

      expect(cache.get('foo/a')).toBeUndefined();
      expect(cache.get('foo/b')).toBeUndefined();
      expect(cache.get('bar/c')).toBe(3);
    });

    it('"google_tasks_abc_*" clears all task-list entries for list abc', () => {
      const cache = new MemoryCache();
      cache.set('google_tasks_abc_10_first', 'page1', 60_000);
      cache.set('google_tasks_abc_10_second', 'page2', 60_000);
      cache.set('google_tasks_xyz_10_first', 'other', 60_000);

      cache.clear('google_tasks_abc_*');

      expect(cache.get('google_tasks_abc_10_first')).toBeUndefined();
      expect(cache.get('google_tasks_abc_10_second')).toBeUndefined();
      expect(cache.get('google_tasks_xyz_10_first')).toBe('other');
    });

    it('"*" clears all keys (empty prefix matches everything)', () => {
      const cache = new MemoryCache();
      cache.set('a', 1, 60_000);
      cache.set('b', 2, 60_000);

      cache.clear('*');

      expect(cache.size()).toBe(0);
    });

    it('only the first "*" is the wildcard boundary', () => {
      const cache = new MemoryCache();
      cache.set('a*b', 1, 60_000); // literal '*' in key is OK
      cache.set('a*c', 2, 60_000);
      cache.set('a/b', 3, 60_000);

      cache.clear('a*');

      // 'a*' prefix matches all keys starting with 'a' (literal '*' in keys
      // doesn't change prefix matching).
      expect(cache.get('a*b')).toBeUndefined();
      expect(cache.get('a*c')).toBeUndefined();
      expect(cache.get('a/b')).toBeUndefined();
    });
  });

  describe('exact-match pattern', () => {
    it('"foo" without "*" only clears the exact key', () => {
      const cache = new MemoryCache();
      cache.set('foo', 1, 60_000);
      cache.set('foobar', 2, 60_000);

      cache.clear('foo');

      expect(cache.get('foo')).toBeUndefined();
      expect(cache.get('foobar')).toBe(2);
    });

    it('clearing a non-existent key is a no-op', () => {
      const cache = new MemoryCache();
      cache.set('a', 1, 60_000);
      cache.clear('nonexistent');
      expect(cache.get('a')).toBe(1);
    });
  });
});

// =============================================================================
// Per-instance isolation (G3)
// =============================================================================

describe('MemoryCache — per-instance isolation', () => {
  it('two instances do not share entries', () => {
    const cacheA = new MemoryCache();
    const cacheB = new MemoryCache();

    cacheA.set('shared-key', 'A', 60_000);
    cacheB.set('shared-key', 'B', 60_000);

    expect(cacheA.get('shared-key')).toBe('A');
    expect(cacheB.get('shared-key')).toBe('B');
  });

  it('clearing one instance does not affect another', () => {
    const cacheA = new MemoryCache();
    const cacheB = new MemoryCache();

    cacheA.set('key', 'A', 60_000);
    cacheB.set('key', 'B', 60_000);

    cacheA.clear();

    expect(cacheA.get('key')).toBeUndefined();
    expect(cacheB.get('key')).toBe('B');
  });

  it('a class implementing CacheProvider could replace MemoryCache', () => {
    // Compile-time + runtime smoke test: custom provider works the same.
    const customStore = new Map<string, { v: unknown; e: number | null }>();
    const custom = {
      get<T>(key: string): T | undefined {
        const entry = customStore.get(key);
        if (!entry) return undefined;
        if (entry.e !== null && Date.now() >= entry.e) {
          customStore.delete(key);
          return undefined;
        }
        return entry.v as T;
      },
      set<T>(key: string, value: T, ttlMs: number): void {
        customStore.set(key, { v: value, e: ttlMs > 0 ? Date.now() + ttlMs : null });
      },
      clear(pattern?: string): void {
        if (pattern === undefined) {
          customStore.clear();
          return;
        }
        const starIdx = pattern.indexOf('*');
        if (starIdx === -1) {
          customStore.delete(pattern);
          return;
        }
        const prefix = pattern.slice(0, starIdx);
        for (const key of customStore.keys()) {
          if (key.startsWith(prefix)) customStore.delete(key);
        }
      },
    };

    custom.set('key', 'value', 60_000);
    expect(custom.get('key')).toBe('value');
    custom.clear();
    expect(custom.get('key')).toBeUndefined();
  });
});

// =============================================================================
// Inspection helpers
// =============================================================================

describe('MemoryCache — inspection helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('size() returns the number of non-expired entries', () => {
    const cache = new MemoryCache();
    expect(cache.size()).toBe(0);
    cache.set('a', 1, 60_000);
    cache.set('b', 2, 60_000);
    expect(cache.size()).toBe(2);
  });

  it('evictExpired() removes expired entries', () => {
    const cache = new MemoryCache();
    cache.set('a', 1, 100);
    cache.set('b', 2, 10_000);

    vi.advanceTimersByTime(500);
    cache.evictExpired();

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
  });
});
