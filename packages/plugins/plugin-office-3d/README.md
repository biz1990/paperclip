# @paperclipai/plugin-office-3d

A read-only 3D view of a company in Paperclip, opened at `/:companyPrefix/office`.

- Each department is a room. With one root agent that has reports (for example an analysis lead over department heads), each direct report and its team is a room, and the root has its own room. Otherwise each root agent and its team is a room.
- Each agent sits at a desk, colored by live status: working, idle, paused, error, or waiting for hire approval. A working agent bobs; an agent in error pulses. An orange marker shows an agent with a request waiting for the board.
- The board's desk in front shows one block per approval waiting for a decision, with a count by type (hires, budget, secret uses, change requests, and so on).
- Click an agent to see its department, status, tasks in progress, and links to the agent and its tasks.
- The page refreshes every 20 seconds while it is visible.

The worker reads agents, in-progress tasks, and open approvals (`agents.read`, `issues.read`, `approvals.read`). It changes nothing. `three` is bundled into the UI module.

## Local install (dev)

```bash
pnpm --filter @paperclipai/plugin-office-3d build
npx paperclipai plugin install ./packages/plugins/plugin-office-3d
```

Then open `/<company-prefix>/office`.

## Verify

```bash
pnpm --filter @paperclipai/plugin-office-3d typecheck
pnpm --filter @paperclipai/plugin-office-3d test
pnpm --filter @paperclipai/plugin-office-3d build
```
