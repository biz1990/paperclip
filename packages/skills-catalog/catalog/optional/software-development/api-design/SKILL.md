---
name: api-design
description: Design or change an HTTP API that clients can rely on. Resources and verbs, request and response shapes, validation, errors, pagination, auth, versioning, and an example per endpoint, written down before the code.
key: paperclipai/optional/software-development/api-design
recommendedForRoles:
  - cto
  - engineer
tags:
  - api
  - rest
  - design
  - contracts
---

# API Design

An API is a contract. Write it down, agree on it, then build it, so the client, the web app, and the mobile app are not guessing.

## When to use

- A task adds or changes an endpoint, a webhook, or an integration with a client's system.
- Two teams (for example web and mobile) depend on the same backend.

## Write the contract first

For each endpoint, write in the task or a doc:

- **Method and path:** nouns for resources, verbs from HTTP. `GET /orders/{id}`, `POST /orders`, `PATCH /orders/{id}`.
- **Auth:** who may call it and what each role sees. Every query is scoped to the caller's tenant or company.
- **Request:** fields, types, required or optional, limits (length, range, format). Reject unknown or invalid input with 400 or 422.
- **Response:** fields and types, with one full example. Use ISO 8601 UTC timestamps, string IDs, and integer minor units for money (with a currency code).
- **Errors:** one shape for all errors, for example `{ "error": "message", "code": "order_not_found", "details": {} }`. Use 401 for unauthenticated, 403 for forbidden, 404 for missing or not visible, 409 for conflicts, 422 for validation, 429 for rate limits.
- **Lists:** paginate from the start (`limit` + `cursor`), with a stable sort order and a maximum `limit`.
- **Idempotency:** `POST` that creates or charges accepts an `Idempotency-Key` or is safe to retry.

## Changing an existing API

- Adding an optional field or a new endpoint is safe. Removing or renaming a field, changing a type, or making a field required breaks clients.
- For a breaking change, add a new version or a new field, keep the old one working, and tell the account lead which clients must update and by when.

## Done means

- The contract is in the task, the code matches it, and there is a test for each status code the endpoint can return.
- The client-facing docs or the OpenAPI file are updated in the same pull request.
