import { afterEach, describe, expect, it } from 'vitest';
import { GoogleTasksApiError } from '../errors';
import {
  configure,
  getDefaultClient,
  hasDefaultClient,
  resetDefaultClient,
  setDefaultClient,
} from './configure';
import { TasksApi } from './tasks-api';
import { mockAuth } from './test-helpers';

describe('configure() lifecycle', () => {
  afterEach(() => {
    resetDefaultClient();
  });

  describe('configure()', () => {
    it('creates a TasksApi and installs it as default', () => {
      expect(hasDefaultClient()).toBe(false);
      const api = configure({ auth: mockAuth() });
      expect(hasDefaultClient()).toBe(true);
      expect(api).toBeInstanceOf(TasksApi);
    });

    it('returns the same instance that getDefaultClient returns', () => {
      const api = configure({ auth: mockAuth() });
      expect(getDefaultClient()).toBe(api);
    });

    it('replaces the previous default when called again', () => {
      const first = configure({ auth: mockAuth('token-1') });
      const second = configure({ auth: mockAuth('token-2') });
      expect(getDefaultClient()).toBe(second);
      expect(getDefaultClient()).not.toBe(first);
    });
  });

  describe('getDefaultClient()', () => {
    it('throws NOT_CONFIGURED error when no client is configured', () => {
      expect(() => getDefaultClient()).toThrow(GoogleTasksApiError);
      try {
        getDefaultClient();
      } catch (err) {
        expect(err).toBeInstanceOf(GoogleTasksApiError);
        const apiErr = err as GoogleTasksApiError;
        expect(apiErr.code).toBe('NOT_CONFIGURED');
        expect(apiErr.retryable).toBe(false);
        expect(apiErr.message).toContain('configure');
      }
    });

    it('returns the configured client', () => {
      const api = configure({ auth: mockAuth() });
      expect(getDefaultClient()).toBe(api);
    });
  });

  describe('setDefaultClient()', () => {
    it('installs a pre-built TasksApi as the default', () => {
      const api = new TasksApi({ auth: mockAuth() });
      setDefaultClient(api);
      expect(getDefaultClient()).toBe(api);
    });

    it('replaces the previous default', () => {
      const first = new TasksApi({ auth: mockAuth() });
      const second = new TasksApi({ auth: mockAuth() });
      setDefaultClient(first);
      setDefaultClient(second);
      expect(getDefaultClient()).toBe(second);
    });
  });

  describe('resetDefaultClient()', () => {
    it('clears the default client', () => {
      configure({ auth: mockAuth() });
      expect(hasDefaultClient()).toBe(true);
      resetDefaultClient();
      expect(hasDefaultClient()).toBe(false);
    });

    it('causes getDefaultClient to throw after reset', () => {
      configure({ auth: mockAuth() });
      resetDefaultClient();
      expect(() => getDefaultClient()).toThrow(GoogleTasksApiError);
    });
  });

  describe('hasDefaultClient()', () => {
    it('returns false initially', () => {
      expect(hasDefaultClient()).toBe(false);
    });

    it('returns true after configure()', () => {
      configure({ auth: mockAuth() });
      expect(hasDefaultClient()).toBe(true);
    });

    it('returns false after resetDefaultClient()', () => {
      configure({ auth: mockAuth() });
      resetDefaultClient();
      expect(hasDefaultClient()).toBe(false);
    });
  });
});
