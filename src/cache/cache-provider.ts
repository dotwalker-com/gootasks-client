/**
 * CacheProvider contract.
 *
 * A swappable cache that the Google Tasks API client uses to memoize
 * responses (e.g. task lists with a 5-minute TTL, tasks with a 2-minute TTL).
 *
 * Implementations must:
 *   - Return `undefined` from `get()` when a key is absent OR expired.
 *   - Honour TTL: an entry set with `ttlMs > 0` must not be returned after
 *     `ttlMs` milliseconds have elapsed.
 *   - Treat `clear(pattern)` as a literal-prefix match when `pattern` contains
 *     `*` (the first `*` is the wildcard boundary; everything before it is
 *     matched as a literal prefix).
 *   - Treat `clear(pattern)` as an exact-key match when `pattern` has no `*`.
 *   - Treat `clear()` with no argument as "clear everything".
 *
 * Implementations should:
 *   - Be safe to instantiate multiple times (per-instance isolation —
 *     one cache's contents MUST NOT leak into another's).
 *   - Be safe to share across authenticated users only when paired with
 *     an `AuthProvider` that namespaces keys per user (this contract does
 *     not enforce namespacing).
 */
export interface CacheProvider {
  /**
   * Retrieve a cached value by key.
   * @returns The stored value, or `undefined` if absent or expired.
   */
  get<T>(key: string): T | undefined;

  /**
   * Store a value with a time-to-live.
   *
   * @param key - The cache key.
   * @param value - The value to store.
   * @param ttlMs - Time-to-live in milliseconds. `0` or negative means
   *                "no expiration" (store indefinitely).
   */
  set<T>(key: string, value: T, ttlMs: number): void;

  /**
   * Invalidate cached entries.
   *
   * @param pattern - Optional pattern to select entries to clear:
   *   - `undefined` → clear all entries.
   *   - Contains `*` → treat the substring before the first `*` as a literal
   *     prefix and clear all keys that start with it.
   *   - No `*` → only clear the entry with the exact key.
   */
  clear(pattern?: string): void;
}
