# Changelog

All notable changes to `@dotwalker-com/gootasks-client` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Until `v1.0.0` is reached, **any minor bump MAY include breaking changes**.

---

## [0.1.0] — 2026-08-21

First stable release. Code-identical to `0.1.0-rc.2`; promotes the
release-candidate line (`rc.1` → `rc.1.1` → `rc.2`) to GA after Kanbris
dogfooding passed. Published with the default `latest` dist-tag.

See `[0.1.0-rc.1]` below for the full feature set and `[0.1.0-rc.2]` for
the latest fixes — both are consolidated into this release.

---

## [0.1.0-rc.2] — 2026-08-03

Correctness fixes identified during API coverage audit.

### Fixed

- **Network error retry** — `AuthenticatedFetchClient` now retries on fetch
  `TypeError` (network failures) with exponential backoff, matching the
  `retryable: true` flag already set on `NETWORK_ERROR`. Previously network
  errors were thrown immediately despite being marked retryable.
- **`tasks.insert` query params** — `parent` and `previous` are now sent as
  query parameters per the Google Tasks API specification, not in the request
  body. This fixes an internal inconsistency with `tasks.move()` (which already
  used query params). **Migration note:** Kanbris call sites passing `parent`
  inside the `createTask()` body must move it to the task object (the library
  now extracts it automatically).

### Added

- **COVERAGE.md** — Google Tasks API endpoint coverage matrix documenting
  all 14 REST endpoints against the library's implementation.
- **Network error retry test** — verifies retry count and backoff calls.

---

## [0.1.0-rc.1.1] — 2026-07-31

Patch release fixing the ESM publishing bug discovered during Kanbris
dogfooding (Phase 9.1).

### Fixed

- **Extensionless relative imports** — all `from './types'` etc. now include
  `.js` extension (`from './types.js'`). Node's native ESM loader rejects
  extensionless imports; this caused runtime errors when Kanbris ran unit
  tests against the published package. Webpack/turbopack handled it fine
  (production builds worked), but the fix ensures compatibility with all
  ESM consumers.

### Migration from rc.1

```bash
pnpm add @dotwalker-com/gootasks-client@0.1.0-rc.1.1 --save-exact
```

If you added `server.deps.inline` to your vitest config as a workaround,
you can now remove it.

---

## [0.1.0-rc.1] — 2026-07-30

First release candidate. Extracted from the Kanbris app's production-tested
`google-tasks-api.ts` (~679 lines). See `docs/PARITY.md` for the full
behavioral comparison between the original Kanbris code and this library.

### Added

- **Full REST CRUD** for task lists and tasks (13 public functions + 3 classes):
  - `TasksApi` — top-level client composing `lists` and `tasks` resources.
  - `TaskListsApi` — `list`, `get`, `create`, `update` (PUT), `patch` (PATCH), `delete`, `rename`.
  - `TasksApiMethods` — `list`, `get`, `create`, `update`, `delete`, `move`, `clearCompleted`.
  - 13 standalone function wrappers preserving the original Kanbris signatures
    (`getTasks`, `createTask`, `deleteTask`, `getTaskLists`, `createTaskList`, etc.).
- **`configure()` lifecycle** — explicit global-client registration for standalone
  wrappers. Throws `NOT_CONFIGURED` if called before `configure()`.
- **Error hierarchy** (7 classes extending plain `Error`):
  `GoogleTasksApiError` (base), `AuthenticationFailedError` (401),
  `PermissionDeniedError` (403), `TaskNotFoundError` (404),
  `TaskListNotFoundError` (404), `RateLimitError` (429), `ApiError` (other).
- **`createErrorFromResponse()` factory** — maps HTTP status to error subclass.
- **Rate limiting with retry** — 429 retry (3 attempts, exponential backoff,
  `Retry-After` honored as delta-seconds and HTTP-date).
- **Caching layer** — `CacheProvider` interface + `MemoryCache` (in-memory Map
  with TTL and wildcard invalidation). Default TTLs: task lists 5 min, tasks 2 min.
- **Auth abstraction** — `AuthProvider` interface (single method:
  `getAccessToken()`). Consumers supply their own implementation (Kanbris,
  Google Identity Services, google-auth-library, etc.).
- **Field masking** — `DEFAULT_GET_TASKS_FIELDS` constant reduces API payload by 30-50%.
- **RFC 3339 date validation** — `isValidRfc3339()` + `appendValidatedDateParam()`
  for query parameter construction.
- **Type guards** — `isGoogleTask()`, `isGoogleTaskList()` (narrow by `kind` field).
- **TypeScript types** for all Google Tasks API resources (12 interfaces).
- **`backoff` utility** — `calculateBackoffWithJitter()` with configurable jitter.
- **`parseRetryAfterHeader()`** — RFC 7231 §7.1.3 parsing.
- **`isRetryableError()`** — checks retryable flag on `GoogleTasksApiError` + fetch `TypeError`.
- **CI/CD** — GitHub Actions (matrix Node 18/20/22, publish with provenance).
- **MSW-based request-contract tests** (14 tests) + **integration tests** (6 tests).
- **Parity matrix** (`docs/PARITY.md`) documenting every behavioral change.

### Intentional changes (vs original Kanbris code)

See `docs/PARITY.md` for the full matrix. Summary:

1. **`moveTask` uses retry path** — original used raw `fetch()` (no retry).
   Library routes through `AuthenticatedFetchClient` (429 retry + error mapping).
2. **`moveTask` return type** — `Promise<void>` → `Promise<GoogleTask>` (response parsed).
3. **403 error** — `SheetPermissionError` (Sheets-specific) → `PermissionDeniedError` (Task-appropriate).
4. **404 disambiguation** — operation-string regex → explicit `context.taskId` / `context.taskListId`.
5. **Error base class** — `SyncError` (Kanbris-specific) → plain `Error`.
6. **Auth** — singleton `GoogleAuthService` → injected `AuthProvider`.
7. **Token clearing on 401** — automatic → consumer responsibility.
8. **Cache** — shared `performanceOptimizer` singleton → per-instance `MemoryCache`.

### Test coverage

- **238 tests** (unit + contract + integration).
- **97.03%** statement coverage, **90.09%** branch coverage.
- Zero runtime dependencies.

### Known limitations

- **ESM-only** — no CommonJS build. Consumers must use `import`.
- **No built-in auth providers** — consumers supply their own `AuthProvider`.
  Built-in GIS / google-auth-library providers deferred to v0.2.
- **No rate-limit event emitter** — deferred to v0.2.

---

## [Unreleased]

### Planned for v0.2

- Built-in `AuthProvider` for Google Identity Services (browser).
- Built-in `AuthProvider` for `google-auth-library` (server).
- Rate-limit event emitter: `api.on('rate-limit', handler)`.
