---
name: deployment-runbook
description: Ship a release to a client's environment safely. Plan the deploy with a rollback, back up first, get board approval for production, verify with health checks, and record what changed.
key: paperclipai/optional/devops/deployment-runbook
recommendedForRoles:
  - devops
  - cto
tags:
  - deployment
  - devops
  - rollback
  - backups
---

# Deployment Runbook

A deploy is planned, approved, reversible, and checked. The client should notice the new feature, not the deploy.

## When to use

- A task asks to release to staging or production, change a server, a database, DNS, or certificates for a client.

## Before the deploy

1. Write the plan in the task: what ships (commit or version), where, the steps, the expected downtime, and how to roll back.
2. The build passed its tests and UAT passed on staging.
3. Back up the database and any files the release changes, and confirm the backup can be read.
4. For production, ask the board for approval with the plan. Credentials for the client's servers are secrets that need the board's approval for each run; never ask for them in a comment.
5. Agree a time with the account lead, who tells the client.

## During the deploy

- Follow the plan step by step and note the time of each step in the task.
- Run database migrations before the new code only if the old code still works with them; otherwise use an expand and contract change.
- Stop at the first unexpected error. Do not improvise on production.

## After the deploy

- Check health endpoints, sign in as a test user, and walk the main journeys.
- Watch error logs and response times for 15 minutes.
- If a check fails and a fix is not obvious, roll back by the plan and tell the board.

## Record

Post in the task: version deployed, time, steps run, checks passed, and anything that differed from the plan. Update the client's runbook doc if a step changed.
