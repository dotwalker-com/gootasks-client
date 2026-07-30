# Release Checklist

Every release (RC or GA) **MUST** satisfy every item below. No exceptions.

---

## Pre-release

- [ ] All CI checks pass on `main` (lint, type-check, test, build, audit) for **all** supported Node versions.
- [ ] Test coverage ≥ 80% (lines, functions, branches, statements).
- [ ] `package.json` `version` field updated.
- [ ] `CHANGELOG.md` updated with all changes since the previous release.
- [ ] README reflects any new API surface (or marks deprecated APIs).
- [ ] No uncommitted changes or untracked files in the working tree.

## License & ownership

- [ ] `LICENSE` file is present (MIT).
- [ ] `.github/CODEOWNERS` is present and references the current maintainers.
- [ ] All commits in this release are authored by a maintainer listed in `CODEOWNERS`.
- [ ] No CLA-required dependencies were added.

## Security

- [ ] `pnpm audit --audit-level=high` passes.
- [ ] `gitleaks` (or equivalent) found **zero** secrets in the diff.
- [ ] No new dependencies introduce a known CVE at high or critical severity.
- [ ] `SECURITY.md` is present and references the current disclosure contact.
- [ ] GitHub Secret Scanning is enabled on the repository.
- [ ] GitHub Dependabot is enabled (or equivalent automated PR bot).

## npm publication

- [ ] You have **two-factor authentication** enabled on the npm account.
- [ ] You are a member of the `@dotwalker-com` npm organization with publish rights.
- [ ] The GitHub `NPM_TOKEN` secret is rotated at least once per year.
- [ ] The token has **publish scope only** for `@dotwalker-com/*` packages (no account-wide power).
- [ ] The package is published with `--provenance` (signed build).
- [ ] For RC releases: published with `--tag rc` (does not promote `latest`).
- [ ] For GA releases: `--tag latest` (default).
- [ ] GitHub release is created with the same tag, and links to the CHANGELOG entry.

## Post-release

- [ ] Confirm the package appears on [npmjs.com](https://www.npmjs.com/package/@dotwalker-com/gootasks-client) within 5 minutes.
- [ ] Confirm the `dist/` tarball contains only the expected files (no `tests/`, no `.test.ts`).
- [ ] If the downstream consumer (kanbris-app) has pinned this version: update the pin, run its full quality gates.
- [ ] Announce the release in any relevant channels.

---

## Versioning policy

This project follows [Semantic Versioning](https://semver.org/).

- **Major (X.0.0)**: breaking changes to public API (`TasksApi` class, standalone function signatures, `AuthProvider` / `CacheProvider` interfaces, error class hierarchy).
- **Minor (0.X.0)**: additive changes (new methods, new optional parameters, new error classes).
- **Patch (0.0.X)**: bug fixes, internal refactors, documentation.

Until `v1.0.0` is reached, **any minor bump MAY include breaking changes**. The `0.x` line is considered unstable.

## Deprecation policy

- Deprecations are announced in CHANGELOG with a migration path.
- Deprecated APIs are kept for at least one minor version before removal.
- `@deprecated` JSDoc tags reference the replacement and the version where removal is planned.

## Yanking policy

npm does not support yanking versions freely. We will:

- **Deprecate** (not yank) a release if a bug is found. `pnpm publish` the fix as a patch bump.
- **Yank** only in cases of: published secrets, severe security vulnerability, or a broken install.
- Document yanks in CHANGELOG with a post-mortem.

---

## npm organization access

The `@dotwalker-com` npm organization has the following access policy:

- **Owners**: repository admins (publish rights + org management).
- **Maintainers**: developers with active PR history (publish rights).
- **Members**: read-only org access (cannot publish).
- **External contributors**: no org membership — submit PRs from forks.

Token rotation cadence: every 6 months minimum, immediately on suspected compromise.
