---
name: security-review
description: Check a change, a feature, or a client system for security problems before it ships. Covers input handling, auth and access, secrets, data protection, dependencies, and infrastructure, and reports findings by severity with a fix for each.
key: paperclipai/optional/security/security-review
recommendedForRoles:
  - cto
  - devops
  - engineer
  - qa
tags:
  - security
  - owasp
  - secrets
  - dependencies
---

# Security Review

Find the ways a change can leak data, give someone access they should not have, or let an attacker run code, and fix them before the client's users find out.

## When to use

- A change touches user input, login, permissions, payments, personal data, files, secrets, or calls to other systems.
- Before a first production release, and before a release that changes how data is stored or shared.
- A client asks for a security check of their system.

## Rules for you

- Test only systems the task names, with test accounts. Never test a client's live system without a board approval in the task.
- Never put a secret, a token, or personal data in a comment, a log, a screenshot, or a commit. Refer to it by name.
- Report a serious finding to the task owner at once. Do not wait for the full review.

## Checklist

**Input and output**
- All input is validated on the server (type, length, range, format), not only in the browser.
- Database access uses parameterized queries or the ORM. No string-built SQL, shell commands, or file paths from user input.
- Output to HTML is escaped by the framework. Raw HTML from users is sanitized.
- File uploads check type and size, are stored outside the web root, and get new names.

**Authentication and access**
- Every endpoint checks who the caller is and whether they may act on that record (no IDOR: changing an ID in the URL must not reveal another customer's data).
- Passwords are hashed with a slow algorithm (bcrypt, scrypt, or Argon2). Login has rate limits. Sessions expire and are invalidated on logout and password change.
- Admin functions need an admin role checked on the server.

**Secrets and configuration**
- No secret in source, config files committed to Git, client-side code, or Docker images. Search the diff and history for keys and tokens.
- Debug mode, stack traces, and default credentials are off in production. CORS allows only known origins.

**Data protection**
- HTTPS everywhere. Personal and payment data is encrypted at rest where the platform allows, and only the fields needed are stored.
- Logs and analytics leave out passwords, tokens, and personal data.

**Dependencies and infrastructure**
- Run the ecosystem's audit (`npm audit`, `pnpm audit`, `pip-audit`, `dotnet list package --vulnerable`) and update or justify each high or critical finding.
- Servers expose only the ports they need. Backups exist and a restore was tested.

## Report

Post one comment with a table: finding, where, severity (**Critical**, **High**, **Medium**, **Low**), and the fix. Critical and High block the release until fixed or until the board accepts the risk in writing. End with what you did not check.
