/**
 * AuthProvider interface.
 *
 * Implementations supply a fresh access token for every API request. The
 * library does NOT cache tokens, refresh them, or know how they are obtained
 * — it only calls `getAccessToken()` once per HTTP request.
 *
 * Implementations MUST:
 *   - Return a non-empty string suitable for `Authorization: Bearer <token>`.
 *   - Reject (throw) if no valid token is available, rather than returning a
 *     falsy value. The library surfaces the rejection as a network/auth error.
 *
 * Implementations SHOULD:
 *   - Cache the token internally if fetching it is expensive.
 *   - Refresh the token transparently when expired.
 *   - Listen for `AuthenticationFailedError` from the library and clear
 *     cached credentials so the next `getAccessToken()` returns a fresh token.
 *
 * Built-in providers for Google Identity Services (browser) and
 * `google-auth-library` (server) are deferred to v0.2 — see the
 * Future section of the plan.
 */
export interface AuthProvider {
  /**
   * Returns a valid access token for use in `Authorization: Bearer <token>`.
   * Throws if no token can be obtained.
   */
  getAccessToken(): Promise<string>;
}
