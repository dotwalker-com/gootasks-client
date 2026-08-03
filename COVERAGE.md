# Google Tasks API Coverage — `@dotwalker-com/gootasks-client` v0.1.0-rc.1.1

> Comparison of every Google Tasks REST API endpoint against the npm package implementation.

## Tasklists

| Google Tasks API Method | Package Equivalent | Comment |
|---|---|---|
| `tasklists.list` GET `/users/@me/lists` | `TaskListsApi.list()` | Covered. Does not expose `maxResults` / `pageToken` query params — always fetches the first page (Google default: up to 1000 lists). |
| `tasklists.get` GET `/users/@me/lists/{tasklist}` | `TaskListsApi.get(taskListId)` | Covered. Direct 1:1 mapping. |
| `tasklists.insert` POST `/users/@me/lists` | `TaskListsApi.create(input)` | Covered. Accepts `{ title: string }`. Title length validation (max 1024 chars) is delegated to the server. |
| `tasklists.update` PUT `/users/@me/lists/{tasklist}` | `TaskListsApi.update(taskListId, input)` | Covered. Full-replacement semantics (PUT). Accepts `{ title: string }`. |
| `tasklists.patch` PATCH `/users/@me/lists/{tasklist}` | `TaskListsApi.patch(taskListId, input)` | Covered. Partial-update semantics (PATCH). Accepts `Partial<{ title: string }>`. |
| `tasklists.delete` DELETE `/users/@me/lists/{tasklist}` | `TaskListsApi.delete(taskListId)` | Covered. Returns `Promise<void>`. |

## Tasks

| Google Tasks API Method | Package Equivalent | Comment |
|---|---|---|
| `tasks.list` GET `/lists/{tasklist}/tasks` | `TasksApiMethods.list(taskListId, options?)` | Covered. Exposes all 11 query params: `maxResults`, `pageToken`, `showCompleted`, `showHidden`, `showDeleted`, `showAssigned`, `updatedMin`, `dueMin`, `dueMax`, `completedMin`, `completedMax`. Also supports `fields` for partial response. Returns `GetTasksResult { tasks, nextPageToken }`. |
| `tasks.get` GET `/lists/{tasklist}/tasks/{task}` | `TasksApiMethods.get(taskListId, taskId)` | Covered. Direct 1:1 mapping. |
| `tasks.insert` POST `/lists/{tasklist}/tasks` | `TasksApiMethods.create(taskListId, task)` | Covered. `parent` and `previous` are sent as query params per API spec (rc.2 fix). Body contains `title`, `notes`, `due`, `status` only. |
| `tasks.update` PUT `/lists/{tasklist}/tasks/{task}` | **Not implemented** | The package only exposes `update()` which uses **PATCH** (partial update). There is no full-replacement PUT endpoint exposed. This is a minor gap — PATCH is sufficient for most use cases. |
| `tasks.patch` PATCH `/lists/{tasklist}/tasks/{task}` | `TasksApiMethods.update(taskListId, taskId, updates)` | Covered (named `update` in the package). Uses PATCH with `Partial<GoogleTask>`. |
| `tasks.delete` DELETE `/lists/{tasklist}/tasks/{task}` | `TasksApiMethods.delete(taskListId, taskId)` | Covered. Returns `Promise<void>`. |
| `tasks.move` POST `/lists/{tasklist}/tasks/{task}/move` | `TasksApiMethods.move(taskListId, taskId, parentId?, previousSiblingId?)` | Partially covered. Missing the `destinationTasklist` query param — tasks can only be moved within the same list, not across lists. |
| `tasks.clear` POST `/lists/{tasklist}/clear` | `TasksApiMethods.clearCompleted(taskListId)` | Covered. Returns `Promise<void>`. |

## Summary

| Metric | Value |
|---|---|
| Total Google Tasks API endpoints | 14 |
| Fully covered | 12 |
| Partially covered | 1 (`tasks.move` — missing `destinationTasklist`) |
| Not covered | 1 (`tasks.update` PUT — only PATCH is exposed) |
| Coverage | **92.9 %** (13 / 14 endpoints have at least partial coverage) |

## Known Limitations (Google Tasks API)

These are limitations of the Google Tasks API itself — not of this package. They affect any client built on top of the REST API.

1. **No starring** — The Google Tasks UI allows starring (pinning) tasks, but the starred state is not exposed in the API response. There is no `starred` field on the `Task` resource. This cannot be implemented by any client.
2. **No deadline time** — The `due` field on the `Task` resource only records date information. The time portion of the timestamp is discarded when setting the due date, and it is not possible to read or write the time that a task is due via the API. The Google Tasks UI shows time-based deadlines, but this functionality is not available through the REST API.

## Additional Observations

1. **`tasks.insert` positioning** — Fixed in rc.2: `parent`/`previous` are now sent as query parameters per the Google API spec. Previously they were sent in the request body (worked by Google's tolerance but was not spec-compliant).
2. **`tasklists.list` pagination** — The package does not expose `maxResults` or `pageToken` for task list listing. Since Google's default limit is 1000 lists (and the hard cap is 2000), this is unlikely to matter in practice.
3. **No `tasks.update` (PUT)** — The package only provides PATCH-based update. A full-replacement PUT would require the caller to send the complete `Task` resource. This is rarely needed and PATCH is the preferred method.
4. **`tasks.move` cross-list** — The `destinationTasklist` parameter is not supported. Moving tasks between lists requires a delete + re-insert workaround.
5. **TypeScript models** — The package's `GoogleTask` and `GoogleTaskList` interfaces cover all fields from the Google API resource schemas, including newer fields like `links`, `webViewLink`, and `assignmentInfo`.
6. **RFC 3339 validation** — The package validates date parameters (`due`, `completed`, `updatedMin`, etc.) before sending requests, preventing quota waste on malformed input. The raw Google API does not perform client-side validation.
7. **Error mapping** — The package maps HTTP status codes to typed error classes (`AuthenticationFailedError`, `RateLimitError`, `TaskNotFoundError`, etc.) with retryability hints. The raw Google API returns generic HTTP errors.
8. **Rate limiting** — The package implements `Retry-After` header parsing and exponential backoff for 429 responses. The raw Google API does not provide client-side rate limiting.