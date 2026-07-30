# Security Policy

## Supported versions

| Version | Supported          |
|---------|--------------------|
| 0.1.x   | :white_check_mark: |
| < 0.1   | :x:                |

## Reporting a vulnerability

**Please do NOT open a public GitHub issue for security vulnerabilities.**

Report vulnerabilities privately to: **security@dotwalker-com.example**

We will:

1. Acknowledge receipt within **48 hours**.
2. Provide an initial assessment within **7 days**.
3. Coordinate disclosure timing with the reporter.
4. Credit the reporter in the fix release notes (unless anonymity is requested).

## Response timeline

- **Critical**: patch within 24 hours, public disclosure within 72 hours.
- **High**: patch within 7 days.
- **Medium**: patch within 30 days.
- **Low**: addressed in the next regular release.

## Scope

This library is a REST client for the Google Tasks API. It does **not**:

- Store credentials. All authentication is delegated to the consumer's `AuthProvider`.
- Make network calls outside Google's `tasks.googleapis.com` domain.
- Persist any data to disk.

Security-relevant areas in scope:

- Token leakage in error messages (errors include `auth.clearTokens()` paths).
- SSRF: library does not accept URLs from user input — base URL is hardcoded.
- Cache poisoning: consumers implementing custom `CacheProvider` must ensure isolation between authenticated users.

## Dependencies

We have **zero runtime dependencies**. All devDependencies are kept up to date via Dependabot and audited in CI (`pnpm audit --audit-level=high`).
