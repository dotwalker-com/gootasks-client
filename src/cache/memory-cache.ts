/**
 * In-memory `CacheProvider` implementation.
 *
 * Stores entries in a private `Map`. Each entry carries an `expiresAt`
 * timestamp; expired entries are lazily evicted on `get()`.
 *
 * This is the default cache used by the API client when no `CacheProvider`
 * is supplied to `TasksApi`. Consumers with their own cache (Redis,
 * IndexedDB, localStorage, etc.) can implement `CacheProvider` directly
 * and inject it via `TasksApi({ cache: ... })`.
 *
 * Isolation: each `new MemoryCache()` has its own Map. One instance's
 * entries never leak into another.
 */

import type { CacheProvider } from './cache-provider.js';

interface CacheEntry {
  value: unknown;
  /**
   * Absolute expiry timestamp (ms since epoch), or `null` for "never expires".
   */
  expiresAt: number | null;
}

export class MemoryCache implements CacheProvider {
  private readonly store = new Map<string, CacheEntry>();

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (entry === undefined) {
      return undefined;
    }
    if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
      // Expired — evict lazily.
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    const expiresAt = ttlMs > 0 ? Date.now() + ttlMs : null;
    this.store.set(key, { value, expiresAt });
  }

  clear(pattern?: string): void {
    if (pattern === undefined) {
      this.store.clear();
      return;
    }

    const starIdx = pattern.indexOf('*');
    if (starIdx === -1) {
      // Exact match only.
      this.store.delete(pattern);
      return;
    }

    const prefix = pattern.slice(0, starIdx);
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  // ===========================================================================
  // Inspection helpers (not part of CacheProvider — useful for tests / debug)
  // ===========================================================================

  /** Current number of (non-expired) entries. Evicts expired entries first. */
  size(): number {
    this.evictExpired();
    return this.store.size;
  }

  /** Remove all expired entries. Called automatically on `get()`. */
  evictExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt !== null && now >= entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }
}
