# @dotwalker-com/gootasks-client

> Browser-first TypeScript client for the [Google Tasks API](https://developers.google.com/tasks).
> Zero runtime dependencies, swappable auth + cache, rate limiting with `Retry-After` support.

[![CI](https://github.com/dotwalker-com/gootasks-client/actions/workflows/ci.yml/badge.svg)](https://github.com/dotwalker-com/gootasks-client/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@dotwalker-com/gootasks-client)](https://www.npmjs.com/package/@dotwalker-com/gootasks-client)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## Why

Existing Google Tasks API clients fall short for modern applications:

| Client | Issue |
|---|---|
| `googleapis` | Server-only (Node.js, no browser) — drags in 2MB of dependencies |
| `gapi.client.tasks` | Deprecated by Google, broken with Next.js SSR |
| Most wrappers | No field masking, no `Retry-After` handling, no swappable cache |

`gootasks-client` fills this gap:

- **Browser-first** — uses the global `fetch` API, zero runtime dependencies.
- **Field masking** — reduce API payload by 30-50% by requesting only the fields you need.
- **Rate limiting** — full 429 handling with `Retry-After` parsing (delta-seconds and HTTP-date) and exponential backoff.
- **Swappable auth** — implement `AuthProvider` with 2 lines. Works with Google Identity Services, `google-auth-library`, or any custom OAuth flow.
- **Swappable cache** — bring your own `CacheProvider`, or use the built-in `MemoryCache`.
- **Isomorphic** — works in Node 18+, browsers, and edge runtimes.

---

## Installation

```bash
# pnpm
pnpm add @dotwalker-com/gootasks-client

# npm
npm install @dotwalker-com/gootasks-client

# yarn
yarn add @dotwalker-com/gootasks-client
```

---

## Quick start

```typescript
import { TasksApi, MemoryCache } from '@dotwalker-com/gootasks-client';

// 1. Implement your auth provider (anywhere you have an access token).
const auth = {
  async getAccessToken(): Promise<string> {
    return yourTokenGetter(); // e.g. Google Identity Services in the browser
  },
};

// 2. Create the API client.
const api = new TasksApi({
  auth,
  cache: new MemoryCache(), // optional — default if omitted
});

// 3. Use it.
const lists = await api.lists.list();
const { tasks } = await api.tasks.list(lists[0].id);
```

### Or: standalone function wrappers (preferred for simple apps)

```typescript
import { configure, getTasks, createTask } from '@dotwalker-com/gootasks-client';

configure({ auth, cache: new MemoryCache() });

const lists = await getTaskLists();
const task = await createTask(lists[0].id, { title: 'Hello, world!' });
```

---

## API overview

### Task Lists

```typescript
api.lists.list()                        // GoogleTaskList[]
api.lists.get(listId)                   // GoogleTaskList
api.lists.create({ title })             // GoogleTaskList
api.lists.update(listId, { title })     // GoogleTaskList (PUT — replaces)
api.lists.patch(listId, { title })      // GoogleTaskList (PATCH — partial)
api.lists.delete(listId)                // void
api.lists.rename(listId, newTitle)      // GoogleTaskList (alias for update)
```

### Tasks

```typescript
api.tasks.list(listId, options?)         // { tasks, nextPageToken? }
api.tasks.get(listId, taskId)            // GoogleTask
api.tasks.create(listId, task)          // GoogleTask
api.tasks.update(listId, taskId, patch) // GoogleTask (PATCH — partial)
api.tasks.delete(listId, taskId)        // void
api.tasks.move(listId, taskId, parent?, previousSibling?) // GoogleTask
api.tasks.clearCompleted(listId)        // void
```

### Pagination

```typescript
let pageToken: string | undefined;
do {
  const { tasks, nextPageToken } = await api.tasks.list(listId, { pageToken });
  // ...process tasks...
  pageToken = nextPageToken;
} while (pageToken);
```

### Field masking

```typescript
const { tasks } = await api.tasks.list(listId, {
  fields: 'items(id,title,due,status),nextPageToken',
});
```

---

## Custom `AuthProvider`

```typescript
import type { AuthProvider } from '@dotwalker-com/gootasks-client';

const auth: AuthProvider = {
  async getAccessToken(): Promise<string> {
    // Browser: Google Identity Services
    // Server: google-auth-library
    // Custom: any OAuth flow
    return 'ya29.a0AcM...';
  },
};
```

## Custom `CacheProvider`

```typescript
import type { CacheProvider } from '@dotwalker-com/gootasks-client';

const cache: CacheProvider = {
  get<T>(key: string): T | undefined {
    return yourCacheStore.get(key);
  },
  set<T>(key: string, value: T, ttlMs: number): void {
    yourCacheStore.set(key, value, ttlMs);
  },
  clear(pattern?: string): void {
    yourCacheStore.clear(pattern);
  },
};
```

---

## Error handling

```typescript
import { GoogleTasksError, RateLimitError, TaskNotFoundError } from '@dotwalker-com/gootasks-client';

try {
  await api.tasks.get(listId, taskId);
} catch (err) {
  if (err instanceof TaskNotFoundError) {
    // Task was deleted remotely
  } else if (err instanceof RateLimitError) {
    // Google's API throttled us — `Retry-After` was exceeded
  } else if (err instanceof GoogleTasksError) {
    // Other Google Tasks API error
  } else {
    throw err; // Unknown — propagate
  }
}
```

---

## Requirements

- **Node.js** 18 or higher (for the global `fetch` API).
- **TypeScript** 5.0 or higher (strict mode recommended).

---

## Development

```bash
pnpm install
pnpm test         # run tests
pnpm test:watch   # watch mode
pnpm type-check   # tsc --noEmit
pnpm lint         # eslint
pnpm build        # build to dist/
```

See [RELEASE.md](./RELEASE.md) for the release checklist and security policy.

---

## License

[MIT](./LICENSE) © dotwalker-com

---

## Related

- [COVERAGE.md](./COVERAGE.md) — Google Tasks API endpoint coverage matrix.
- [docs/PARITY.md](./docs/PARITY.md) — behavioral parity matrix vs the original Kanbris code.
- [kanbris-app](https://github.com/dotwalker-com/kanbris-app) — the kanban app that consumes this library (dogfooding).
