/**
 * Google Tasks API type definitions.
 *
 * All types are derived from the official Google Tasks API v1 reference
 * (https://developers.google.com/tasks/api/v1/reference/tasks).
 * They contain only API-pure fields — no application-specific state.
 *
 * Field casing follows the API's camelCase JSON shape (note: not snake_case,
 * even for fields like `selfLink`). All fields except those marked otherwise
 * are optional because the API allows partial responses via field masking.
 */

// =============================================================================
// Sub-types
// =============================================================================

/**
 * A link associated with a Google Task (e.g. a related Drive file or URL).
 * @see https://developers.google.com/tasks/api/v1/reference/tasks#TaskLink
 */
export interface TaskLink {
  type?: string;
  description?: string;
  link?: string;
}

/**
 * Assignment information for a Google Task (e.g. assigned via Google Spaces).
 * @see https://developers.google.com/tasks/api/v1/reference/tasks#AssignmentInfo
 */
export interface AssignmentInfo {
  surface?: string;
  assignee?: string;
}

/**
 * The status of a Google Task.
 * - `needsAction`: task is pending or in progress.
 * - `completed`: task is marked done.
 */
export type TaskStatus = 'needsAction' | 'completed';

// =============================================================================
// Resource types
// =============================================================================

/**
 * A Google Task.
 *
 * All fields are optional to support partial responses (field masking) and
 * create/update requests where only a subset of fields are provided.
 *
 * @see https://developers.google.com/tasks/api/v1/reference/tasks#Task
 */
export interface GoogleTask {
  /** Task identifier. Omitted on create. */
  id?: string;
  /** Title shown in the UI. Required for create. */
  title?: string;
  /** Free-form notes / description. Max 8192 chars (API-enforced). */
  notes?: string;
  /** Task status. */
  status?: TaskStatus;
  /** Due date in RFC 3339 format (date-only, e.g. "2026-01-15T00:00:00.000Z"). */
  due?: string;
  /** Completion date in RFC 3339 format. Present when status === 'completed'. */
  completed?: string;
  /** Last modification time in RFC 3339 format. */
  updated?: string;
  /** ETag for concurrency control. */
  etag?: string;
  /** URL pointing to this task. */
  selfLink?: string;
  /** Position among siblings under the same parent (string-encoded integer). */
  position?: string;
  /** Parent task identifier. Omit for top-level tasks. */
  parent?: string;
  /** URL to open the task in the Google Tasks UI. */
  webViewLink?: string;
  /** Related links. */
  links?: TaskLink[];
  /** Assignment context (e.g. assigned via Google Spaces). */
  assignmentInfo?: AssignmentInfo;
  /** Whether the task has been hidden from the default view. */
  hidden?: boolean;
  /** Whether the task has been deleted. Deleted tasks are retained for a short period. */
  deleted?: boolean;
  /** Resource type — always `"tasks#task"` for GoogleTask. */
  kind?: string;
}

/**
 * A Google Task List.
 *
 * Required fields reflect the API contract. `kind` is omitted by the API on
 * create responses in some cases, so it remains optional.
 *
 * @see https://developers.google.com/tasks/api/v1/reference/tasklists#TaskList
 */
export interface GoogleTaskList {
  /** Task list identifier. */
  id: string;
  /** Title of the task list. */
  title: string;
  /** Last modification time in RFC 3339 format. */
  updated: string;
  /** URL pointing to this task list. */
  selfLink: string;
  /** Resource type — always `"tasks#taskList"` for GoogleTaskList. */
  kind?: string;
  /** ETag for concurrency control. */
  etag?: string;
}

// =============================================================================
// Response envelopes
// =============================================================================

/**
 * Response envelope for `tasks.tasklists.list`.
 * @see https://developers.google.com/tasks/api/v1/reference/tasklists/list
 */
export interface GoogleTaskListsResponse {
  kind: string;
  etag: string;
  items?: GoogleTaskList[];
  nextPageToken?: string;
}

/**
 * Response envelope for `tasks.tasks.list`.
 * @see https://developers.google.com/tasks/api/v1/reference/tasks/list
 */
export interface GoogleTasksResponse {
  kind: string;
  etag: string;
  items?: GoogleTask[];
  nextPageToken?: string;
}

// =============================================================================
// Mutation request bodies
// =============================================================================

/**
 * Body for `tasks.tasks.insert`.
 * Only `title` is required by the API; everything else is optional.
 * @see https://developers.google.com/tasks/api/v1/reference/tasks/insert
 */
export interface GoogleTaskCreateRequest {
  title: string;
  notes?: string;
  due?: string;
  parent?: string;
  position?: string;
}

/**
 * Body for `tasks.tasks.patch` (partial update).
 * All fields optional; only provided fields are updated.
 * @see https://developers.google.com/tasks/api/v1/reference/tasks/patch
 */
export interface GoogleTaskUpdateRequest {
  title?: string;
  notes?: string;
  status?: TaskStatus;
  due?: string;
  position?: string;
}

// =============================================================================
// Query / option types
// =============================================================================

/**
 * Options accepted by `tasks.tasks.list`.
 * @see https://developers.google.com/tasks/api/v1/reference/tasks/list
 */
export interface GetTasksOptions {
  /** Maximum number of tasks returned per page (default: 20, max: 100). */
  maxResults?: number;
  /** Pagination token from a previous `nextPageToken`. */
  pageToken?: string;
  /** Whether to include completed tasks (default: true). */
  showCompleted?: boolean;
  /** Whether to include hidden tasks (default: true). */
  showHidden?: boolean;
  /** Whether to include deleted tasks (default: false). */
  showDeleted?: boolean;
  /** Whether to include assigned tasks (default: false). */
  showAssigned?: boolean;
  /** Lower bound for `updated` in RFC 3339 format. */
  updatedMin?: string;
  /** Lower bound for `due` in RFC 3339 format. */
  dueMin?: string;
  /** Upper bound for `due` in RFC 3339 format. */
  dueMax?: string;
  /** Lower bound for `completed` in RFC 3339 format. */
  completedMin?: string;
  /** Upper bound for `completed` in RFC 3339 format. */
  completedMax?: string;
  /**
   * Field mask for partial response (Google API field masking).
   * Reduces payload size by 30-50% compared to full retrieval.
   * @see https://developers.google.com/tasks/api/v1/partial-response
   */
  fields?: string;
}

/**
 * Result of a tasks-list call, including pagination.
 */
export interface GetTasksResult {
  tasks: GoogleTask[];
  nextPageToken: string | undefined;
}

// =============================================================================
// Constants
// =============================================================================

/**
 * Default field mask for `tasks.tasks.list`.
 *
 * Requests only the fields most consumers use. Reduces API response payload
 * by 30-50% compared to retrieving the full task objects.
 *
 * Override via `GetTasksOptions.fields` if your consumer needs additional fields.
 */
export const DEFAULT_GET_TASKS_FIELDS =
  'items(id,title,notes,status,due,completed,updated,parent,position,links,hidden,deleted,selfLink,etag),nextPageToken';

// =============================================================================
// Type guards
// =============================================================================

/**
 * Narrow `unknown` to `GoogleTask` by checking the resource `kind`.
 *
 * The Google Tasks API always sets `kind === "tasks#task"` on task resources,
 * making this a reliable check. Returns false for null, primitives, arrays,
 * and resources of other kinds.
 */
export function isGoogleTask(value: unknown): value is GoogleTask {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return kind === 'tasks#task';
}

/**
 * Narrow `unknown` to `GoogleTaskList` by checking the resource `kind`.
 *
 * The Google Tasks API sets `kind === "tasks#taskList"` on task-list resources.
 */
export function isGoogleTaskList(value: unknown): value is GoogleTaskList {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const kind = (value as { kind?: unknown }).kind;
  return kind === 'tasks#taskList';
}
