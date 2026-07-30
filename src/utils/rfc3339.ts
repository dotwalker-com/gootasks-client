/**
 * RFC 3339 date validation for Google Tasks API query parameters.
 *
 * The Google Tasks API requires RFC 3339-formatted strings for date filter
 * parameters (`updatedMin`, `dueMin`, etc.). Sending an invalid value wastes
 * an API round-trip and a quota slot, so we validate before issuing the
 * request.
 */

// =============================================================================
// Validation
// =============================================================================

/**
 * Pattern for RFC 3339 date-time strings.
 *
 * Accepts:
 *   - UTC with `Z`: `2024-01-15T00:00:00Z`
 *   - UTC with fractional seconds: `2024-01-15T00:00:00.000Z`
 *   - Offset with `Z` replaced: `2024-01-15T00:00:00+00:00` or `-05:00`
 *   - Offset with fractional seconds: `2024-01-15T00:00:00.000+00:00`
 *
 * Does NOT accept:
 *   - Date-only strings (`2024-01-15`) — the API requires date-time.
 *   - Strings without a timezone designator.
 *   - Strings with timezone abbreviations (`EST`) — the API requires offsets.
 */
const RFC3339_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Returns `true` if `value` is a valid RFC 3339 date-time string.
 *
 * `undefined` is treated as valid because the Google API treats unset
 * date-filter params as "no constraint" — there's nothing to validate.
 */
export function isValidRfc3339(value: string | undefined): boolean {
  if (value === undefined) {
    return true;
  }
  if (typeof value !== 'string') {
    return false;
  }
  return RFC3339_PATTERN.test(value);
}

// =============================================================================
// URL parameter helper
// =============================================================================

/**
 * Append a date parameter to `URLSearchParams` only if it is valid RFC 3339.
 *
 * Invalid values are silently skipped (with an optional callback for
 * logging). This preserves quota and prevents wasted round-trips.
 *
 * @param params - The URLSearchParams to append to (mutated in place).
 * @param paramName - The query parameter name (e.g. `"updatedMin"`).
 * @param value - The value to validate and append.
 * @param onInvalid - Optional callback invoked when validation fails.
 */
export function appendValidatedDateParam(
  params: URLSearchParams,
  paramName: string,
  value: string | undefined,
  onInvalid?: (paramName: string, value: string) => void
): void {
  if (value === undefined || value === '') {
    return;
  }
  if (isValidRfc3339(value)) {
    params.append(paramName, value);
    return;
  }
  if (onInvalid) {
    onInvalid(paramName, value);
  }
}
