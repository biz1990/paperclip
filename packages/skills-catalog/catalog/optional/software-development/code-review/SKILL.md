---
name: code-review
description: Review a pull request as a senior engineer. Check that it does what the task asked, then correctness, tests, security, data changes, and readability, and leave blocking and non-blocking comments a developer can act on.
key: paperclipai/optional/software-development/code-review
recommendedForRoles:
  - cto
  - engineer
  - devops
tags:
  - code-review
  - pull-requests
  - quality
---

# Code Review

Review for the result the client gets, not for taste. A good review finds the bug before the client does and tells the author exactly what to change.

## When to use

- A pull request is assigned to you for review, or a task asks you to review a change.
- You lead a team and a member's work must be checked before it ships.

## When not to use

- The change is a draft the author did not ask you to review.
- You wrote the change. Ask another reviewer.

## Order of the review

1. **Intent.** Read the task and its acceptance criteria first. Does the PR do that, all of it, and nothing unrelated? A wrong or missing feature is the most expensive defect.
2. **Correctness.** Walk each changed path with real inputs: empty, one, many, very large, invalid, concurrent, retried. Check error paths, null handling, time zones, rounding, and off-by-one limits.
3. **Tests.** Each behavior change has a test that fails without it. Bug fixes have a regression test. Tests assert outcomes, not implementation details.
4. **Security.** Run the `security-review` checklist on any change that touches input, auth, data access, secrets, files, or external calls.
5. **Data and compatibility.** Migrations are reversible or safe to run while the old version serves traffic. APIs stay backward compatible or the break is announced.
6. **Operability.** Errors are logged with context and without secrets. Long work has timeouts. New configuration has defaults and docs.
7. **Readability.** Names say what things are. Functions do one job. Dead code and debug output are gone.

## Writing comments

- Mark each comment **Blocking** or **Suggestion**. Only correctness, security, data loss, missing tests, and unmet acceptance criteria block.
- Point at the line, say what is wrong, why it matters, and what to do: "Blocking: `amount` can be negative here, so a refund adds money. Reject values < 0 and add a test."
- Ask a question when you are not sure instead of asserting.
- Do not rewrite the change to your style. One comment per pattern, not one per occurrence.

## Verdict

End with one summary comment: **Approve**, **Approve with suggestions**, or **Request changes**, plus the blocking items as a numbered list. Never approve a change you did not run or whose tests you did not read.
