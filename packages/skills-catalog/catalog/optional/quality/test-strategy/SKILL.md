---
name: test-strategy
description: Decide what to test and write tests that catch real bugs. Plan unit, integration, and end-to-end coverage for a feature from its acceptance criteria, write the tests, and prove a bug fix with a test that fails first.
key: paperclipai/optional/quality/test-strategy
recommendedForRoles:
  - engineer
  - qa
  - cto
tags:
  - testing
  - tdd
  - quality
  - regression
---

# Test Strategy

Tests are how the team knows a change works and keeps working. Plan them from the acceptance criteria, not from the code.

## When to use

- You start a feature or a bug fix.
- You lead a team and must decide what coverage a release needs.

## Plan from the acceptance criteria

For each acceptance criterion, write one or more cases: **Given** a state, **when** an action, **then** a result. Add the edges: empty, maximum, invalid input, no permission, a failure of the service you call, and a retry.

Pick the cheapest level that proves each case:

| Level | Use it for | Speed |
| --- | --- | --- |
| Unit | Rules, calculations, parsing, branches in one module | Milliseconds |
| Integration | Database queries, API endpoints, messages between modules, with real dependencies where practical | Seconds |
| End-to-end | The few main journeys a client relies on (sign in, buy, submit) through the real UI | Tens of seconds |

Most cases are unit and integration tests. Keep end-to-end tests to the main journeys.

## Writing good tests

- One behavior per test, named for it: `refuses a refund larger than the payment`.
- Assert what the user or caller sees, not private details, so a refactor does not break the test.
- No sleeping for time: use a fake clock. No dependence on test order or on data another test left.
- Test data is created in the test. Never use a client's real data.

## Fixing a bug

1. Reproduce it.
2. Write a test that fails because of the bug.
3. Fix the code.
4. See the test pass and run the related tests.

## Report

In the pull request or task, list what you tested at each level, the command to run the tests, and the result. Say plainly what is not covered and why.
