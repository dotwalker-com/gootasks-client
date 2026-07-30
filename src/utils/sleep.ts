/**
 * Sleep for the specified number of milliseconds.
 *
 * Resolves with `void` after the delay. Rejects only if the timer itself
 * is interrupted (rare; e.g. `clearTimeout` called externally).
 *
 * Exposed as a named export so consumers (and tests) can swap the
 * implementation via dependency injection — the fetch-client accepts a
 * `sleepFn` parameter for this purpose.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
