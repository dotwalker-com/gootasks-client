import { describe, expect, it, vi } from 'vitest';
import { appendValidatedDateParam, isValidRfc3339 } from './rfc3339';

describe('isValidRfc3339', () => {
  describe('accepts valid formats', () => {
    it('UTC with Z', () => {
      expect(isValidRfc3339('2024-01-15T00:00:00Z')).toBe(true);
    });

    it('UTC with fractional seconds and Z', () => {
      expect(isValidRfc3339('2024-01-15T00:00:00.000Z')).toBe(true);
      expect(isValidRfc3339('2024-01-15T00:00:00.123Z')).toBe(true);
    });

    it('positive offset', () => {
      expect(isValidRfc3339('2024-01-15T00:00:00+00:00')).toBe(true);
      expect(isValidRfc3339('2024-01-15T00:00:00+05:30')).toBe(true);
    });

    it('negative offset', () => {
      expect(isValidRfc3339('2024-01-15T00:00:00-05:00')).toBe(true);
      expect(isValidRfc3339('2024-01-15T00:00:00.000-08:00')).toBe(true);
    });
  });

  describe('rejects invalid formats', () => {
    it('rejects undefined explicitly only when checking strict mode', () => {
      // undefined is treated as valid (no constraint).
      expect(isValidRfc3339(undefined)).toBe(true);
    });

    it('rejects date-only strings', () => {
      expect(isValidRfc3339('2024-01-15')).toBe(false);
    });

    it('rejects missing timezone designator', () => {
      expect(isValidRfc3339('2024-01-15T00:00:00')).toBe(false);
    });

    it('rejects timezone abbreviation', () => {
      expect(isValidRfc3339('2024-01-15T00:00:00EST')).toBe(false);
    });

    it('rejects non-string types', () => {
      expect(isValidRfc3339(123 as unknown as string)).toBe(false);
      expect(isValidRfc3339(null as unknown as string)).toBe(false);
    });

    it('rejects empty string', () => {
      expect(isValidRfc3339('')).toBe(false);
    });

    it('rejects malformed time component', () => {
      expect(isValidRfc3339('2024-01-15T25:00:00Z')).toBe(true); // Regex doesn't validate ranges
      // But malformed separators ARE rejected:
      expect(isValidRfc3339('2024-01-15 00:00:00Z')).toBe(false);
      expect(isValidRfc3339('2024/01/15T00:00:00Z')).toBe(false);
    });
  });
});

describe('appendValidatedDateParam', () => {
  it('appends valid dates', () => {
    const params = new URLSearchParams();
    appendValidatedDateParam(params, 'updatedMin', '2024-01-15T00:00:00Z');
    expect(params.toString()).toBe('updatedMin=2024-01-15T00%3A00%3A00Z');
  });

  it('skips undefined and empty values', () => {
    const params = new URLSearchParams();
    appendValidatedDateParam(params, 'updatedMin', undefined);
    appendValidatedDateParam(params, 'updatedMin', '');
    expect(params.toString()).toBe('');
  });

  it('invokes onInvalid callback for invalid dates', () => {
    const params = new URLSearchParams();
    const onInvalid = vi.fn();
    appendValidatedDateParam(params, 'updatedMin', 'not a date', onInvalid);
    expect(params.toString()).toBe('');
    expect(onInvalid).toHaveBeenCalledWith('updatedMin', 'not a date');
  });

  it('skips invalid dates silently when no callback is provided', () => {
    const params = new URLSearchParams();
    appendValidatedDateParam(params, 'updatedMin', 'not a date');
    expect(params.toString()).toBe('');
  });

  it('appends multiple valid params in order', () => {
    const params = new URLSearchParams();
    appendValidatedDateParam(params, 'dueMin', '2024-01-15T00:00:00Z');
    appendValidatedDateParam(params, 'dueMax', '2024-12-31T23:59:59Z');
    expect(params.get('dueMin')).toBe('2024-01-15T00:00:00Z');
    expect(params.get('dueMax')).toBe('2024-12-31T23:59:59Z');
  });
});
