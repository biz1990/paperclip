# @paperclipai/plugin-office-3d

A read-only 3D view of a company in Paperclip, opened at `/:companyPrefix/office`.

- Each department is a room. With one root agent that has reports (for example an analysis lead over department heads), each direct report and its team is a room, and the root has its own room. Otherwise each root agent and its team is a room.
- Each agent is a desk robot with a monitor, keyboard and chair. Its visor, antenna and back panel glow in its live status color: working (types, code scrolls on its screen), idle (looks around), paused (head down), error (waves, red antenna, smoke), or waiting for hire approval (see-through).
- An agent with a request waiting for the board walks to the board's desk carrying it and queues there until the board decides, then walks back.
- The board's desk shows a stack of papers, one per approval waiting, and a count by type (hires, budget, secret uses, change requests, and so on).
- An activity feed lists what changed since the last refresh, in Vietnamese ("Dev bắt đầu làm AG-1 …", "Sales Lead mang yêu cầu tới bàn Giám đốc"). Click a line to fly to that agent.
- Day and night lighting, auto-rotate, an overview button, glass partitions, plants, and room lamps at night.
- Click an agent to fly the camera to it and see its department, status, tasks in progress, and links.
- The page refreshes every 15 seconds while it is visible.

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
