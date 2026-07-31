/**
 * Standalone function wrappers for ergonomic one-liner usage.
 *
 * Each wrapper delegates to a configured `TasksApi` instance (installed via
 * `configure()`). The function signatures mirror the original Kanbris
 * `google-tasks-api.ts` standalone exports so the migration in Phase 9.2 is
 * a minimal-diff change.
 *
 * Migration tip:
 *
 *   // Before (Kanbris):
 *   import { getTasks, createTask } from '@/features/sync/services/google-tasks-api';
 *
 *   // After (gootasks-client, post-Phase 9.2):
 *   import { getTasks, createTask } from '@dotwalker-com/gootasks-client';
 *
 * For most call sites, the only change is the import path. Configure the
 * client once at app init via `configure({ auth })`.
 */

import type { GetTasksOptions, GetTasksResult, GoogleTask, GoogleTaskList } from './types.js';
import { getDefaultClient } from './configure.js';

// =============================================================================
// Task lists
// =============================================================================

/** List all task lists. */
export function getTaskLists(): Promise<GoogleTaskList[]> {
  return getDefaultClient().lists.list();
}

/** Get a single task list by ID. */
export function getTaskList(taskListId: string): Promise<GoogleTaskList> {
  return getDefaultClient().lists.get(taskListId);
}

/** Create a new task list. */
export function createTaskList(title: string): Promise<GoogleTaskList> {
  return getDefaultClient().lists.create({ title });
}

/** Rename a task list. Thin alias for `update({ title })`. */
export function renameTaskList(taskListId: string, newTitle: string): Promise<GoogleTaskList> {
  return getDefaultClient().lists.rename(taskListId, newTitle);
}

/** Replace a task list (PUT — full update). */
export function updateTaskList(
  taskListId: string,
  updates: { title: string }
): Promise<GoogleTaskList> {
  return getDefaultClient().lists.update(taskListId, updates);
}

/** Partially update a task list (PATCH). */
export function patchTaskList(
  taskListId: string,
  updates: Partial<{ title: string }>
): Promise<GoogleTaskList> {
  return getDefaultClient().lists.patch(taskListId, updates);
}

/** Delete a task list. */
export function deleteTaskList(taskListId: string): Promise<void> {
  return getDefaultClient().lists.delete(taskListId);
}

// =============================================================================
// Tasks
// =============================================================================

// --- getTasks overloads (backward compatible with old Kanbris signature) ---

/** New options-based signature. */
export async function getTasks(
  taskListId: string,
  options?: GetTasksOptions
): Promise<GetTasksResult>;
/** Legacy signature for backward compatibility: `(listId, maxResults, pageToken)`. */
export async function getTasks(
  taskListId: string,
  maxResults?: number,
  pageToken?: string
): Promise<GetTasksResult>;
export async function getTasks(
  taskListId: string,
  optionsOrMaxResults?: GetTasksOptions | number,
  pageToken?: string
): Promise<GetTasksResult> {
  let options: GetTasksOptions | undefined;
  if (typeof optionsOrMaxResults === 'number') {
    options = { maxResults: optionsOrMaxResults };
    if (pageToken !== undefined) {
      options.pageToken = pageToken;
    }
  } else {
    options = optionsOrMaxResults;
    if (pageToken !== undefined && options) {
      options.pageToken = pageToken;
    }
  }
  return getDefaultClient().tasks.list(taskListId, options);
}

/** Create a task in a list. */
export function createTask(taskListId: string, task: Partial<GoogleTask>): Promise<GoogleTask> {
  return getDefaultClient().tasks.create(taskListId, task);
}

/** Patch a task in a list. */
export function updateTask(
  taskListId: string,
  taskId: string,
  updates: Partial<GoogleTask>
): Promise<GoogleTask> {
  return getDefaultClient().tasks.update(taskListId, taskId, updates);
}

/** Delete a task from a list. */
export function deleteTask(taskListId: string, taskId: string): Promise<void> {
  return getDefaultClient().tasks.delete(taskListId, taskId);
}

/** Move a task to a new parent or position. */
export function moveTask(
  taskListId: string,
  taskId: string,
  parentId?: string,
  previousSiblingId?: string
): Promise<GoogleTask> {
  return getDefaultClient().tasks.move(taskListId, taskId, parentId, previousSiblingId);
}

/** Clear all completed tasks in a list. */
export function clearCompletedTasks(taskListId: string): Promise<void> {
  return getDefaultClient().tasks.clearCompleted(taskListId);
}
