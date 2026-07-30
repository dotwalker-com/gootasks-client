import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GET_TASKS_FIELDS,
  isGoogleTask,
  isGoogleTaskList,
} from './types';

describe('isGoogleTask', () => {
  it('returns true for an object with kind="tasks#task"', () => {
    expect(isGoogleTask({ kind: 'tasks#task', id: 'abc' })).toBe(true);
  });

  it('returns true regardless of other fields', () => {
    expect(
      isGoogleTask({
        kind: 'tasks#task',
        id: 'abc',
        title: 'Hello',
        notes: 'World',
        deleted: true,
      })
    ).toBe(true);
  });

  it('returns false for a GoogleTaskList-shaped object', () => {
    expect(isGoogleTask({ kind: 'tasks#taskList', id: 'list1' })).toBe(false);
  });

  it('returns false for an object without kind', () => {
    expect(isGoogleTask({ id: 'abc', title: 'Hello' })).toBe(false);
  });

  it('returns false for null', () => {
    expect(isGoogleTask(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isGoogleTask(undefined)).toBe(false);
  });

  it('returns false for a primitive', () => {
    expect(isGoogleTask('hello')).toBe(false);
    expect(isGoogleTask(42)).toBe(false);
    expect(isGoogleTask(true)).toBe(false);
  });

  it('returns false for an array', () => {
    expect(isGoogleTask([])).toBe(false);
  });

  it('returns false when kind is a non-string value', () => {
    expect(isGoogleTask({ kind: 123 })).toBe(false);
    expect(isGoogleTask({ kind: null })).toBe(false);
  });
});

describe('isGoogleTaskList', () => {
  it('returns true for an object with kind="tasks#taskList"', () => {
    expect(
      isGoogleTaskList({
        kind: 'tasks#taskList',
        id: 'list1',
        title: 'My List',
        updated: '2026-01-15T00:00:00.000Z',
        selfLink: 'https://tasks.googleapis.com/...',
      })
    ).toBe(true);
  });

  it('returns false for a GoogleTask-shaped object', () => {
    expect(isGoogleTaskList({ kind: 'tasks#task', id: 'abc' })).toBe(false);
  });

  it('returns false for an object without kind', () => {
    expect(isGoogleTaskList({ id: 'list1', title: 'My List' })).toBe(false);
  });

  it('returns false for null and undefined', () => {
    expect(isGoogleTaskList(null)).toBe(false);
    expect(isGoogleTaskList(undefined)).toBe(false);
  });

  it('returns false for a primitive', () => {
    expect(isGoogleTaskList('hello')).toBe(false);
    expect(isGoogleTaskList(42)).toBe(false);
  });
});

describe('DEFAULT_GET_TASKS_FIELDS', () => {
  it('starts with items( and ends with ,nextPageToken', () => {
    expect(DEFAULT_GET_TASKS_FIELDS.startsWith('items(')).toBe(true);
    expect(DEFAULT_GET_TASKS_FIELDS.endsWith(',nextPageToken')).toBe(true);
    // The full mask: items(...),nextPageToken — items(...) is fully closed before nextPageToken.
    // Field names use camelCase, so the regex uses [a-zA-Z,]+
    expect(DEFAULT_GET_TASKS_FIELDS).toMatch(/^items\([a-zA-Z,]+\),nextPageToken$/);
  });

  it('requests all commonly-used task fields', () => {
    for (const field of [
      'id',
      'title',
      'notes',
      'status',
      'due',
      'completed',
      'updated',
      'parent',
      'position',
      'links',
      'hidden',
      'deleted',
      'selfLink',
      'etag',
    ]) {
      expect(DEFAULT_GET_TASKS_FIELDS).toContain(field);
    }
  });

  it('does not request fields not in the public API', () => {
    // Sanity check: we should never accidentally include non-API fields.
    expect(DEFAULT_GET_TASKS_FIELDS).not.toContain('workspaceId');
    expect(DEFAULT_GET_TASKS_FIELDS).not.toContain('kanbrisId');
  });
});
