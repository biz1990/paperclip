/**
 * Pure layout model for the 3D office. The worker builds a snapshot from host
 * records; the UI only draws it. Positions are in scene units on the floor
 * plane (x to the right, z towards the viewer).
 */

export type OfficeAgentStatus =
  | "active"
  | "paused"
  | "idle"
  | "running"
  | "error"
  | "pending_approval"
  | "terminated";

export interface OfficeAgentInput {
  id: string;
  name: string;
  title: string | null;
  role: string;
  status: string;
  reportsTo: string | null;
}

export interface OfficeIssueInput {
  id: string;
  title: string;
  identifier?: string | null;
  status: string;
  assigneeAgentId: string | null;
}

export interface OfficeApprovalInput {
  id: string;
  type: string;
  status: string;
  requestedByAgentId: string | null;
}

export interface OfficeAgent {
  id: string;
  name: string;
  title: string | null;
  role: string;
  status: OfficeAgentStatus;
  roomId: string;
  isHead: boolean;
  x: number;
  z: number;
  activeTasks: Array<{ id: string; title: string; identifier: string | null }>;
  waitingApprovals: number;
}

export interface OfficeRoom {
  id: string;
  name: string;
  headAgentId: string | null;
  x: number;
  z: number;
  width: number;
  depth: number;
  agentIds: string[];
}

export interface OfficeSnapshot {
  generatedAt: string;
  rooms: OfficeRoom[];
  agents: OfficeAgent[];
  director: {
    x: number;
    z: number;
    pendingApprovals: number;
    approvalsByType: Record<string, number>;
  };
  totals: { agents: number; running: number; error: number; activeTasks: number };
}

export const DESK_SPACING = 2.4;
export const DESKS_PER_ROW = 3;
export const ROOM_PADDING = 1.4;
export const ROOM_GAP = 2;
const ROOM_WIDTH = DESKS_PER_ROW * DESK_SPACING + ROOM_PADDING * 2 - DESK_SPACING + 2;

const KNOWN_STATUSES = new Set<OfficeAgentStatus>([
  "active",
  "paused",
  "idle",
  "running",
  "error",
  "pending_approval",
  "terminated",
]);

function normalizeStatus(status: string): OfficeAgentStatus {
  return KNOWN_STATUSES.has(status as OfficeAgentStatus) ? (status as OfficeAgentStatus) : "idle";
}

function byName(a: OfficeAgentInput, b: OfficeAgentInput) {
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/**
 * Group agents into rooms. With one root that has reports (for example an
 * analysis lead over department heads), each direct report and its whole
 * subtree is a department room, and the root sits in a "Coordination" room.
 * Otherwise each root and its subtree is one room.
 */
export function groupIntoRooms(agents: OfficeAgentInput[]): Array<{ id: string; name: string; headAgentId: string | null; members: OfficeAgentInput[] }> {
  const live = agents.filter((agent) => agent.status !== "terminated");
  const ids = new Set(live.map((agent) => agent.id));
  const children = new Map<string, OfficeAgentInput[]>();
  const roots: OfficeAgentInput[] = [];
  for (const agent of live) {
    if (agent.reportsTo && ids.has(agent.reportsTo) && agent.reportsTo !== agent.id) {
      const list = children.get(agent.reportsTo) ?? [];
      list.push(agent);
      children.set(agent.reportsTo, list);
    } else {
      roots.push(agent);
    }
  }
  const subtree = (head: OfficeAgentInput): OfficeAgentInput[] => {
    const out: OfficeAgentInput[] = [];
    const seen = new Set<string>();
    const walk = (node: OfficeAgentInput) => {
      if (seen.has(node.id)) return;
      seen.add(node.id);
      out.push(node);
      for (const child of [...(children.get(node.id) ?? [])].sort(byName)) walk(child);
    };
    walk(head);
    return out;
  };
  const roomFor = (head: OfficeAgentInput) => ({
    id: head.id,
    name: head.title?.trim() || head.name,
    headAgentId: head.id,
    members: subtree(head),
  });

  roots.sort(byName);
  if (roots.length === 1 && (children.get(roots[0].id)?.length ?? 0) > 0) {
    const hub = roots[0];
    const departments = [...(children.get(hub.id) ?? [])].sort(byName).map(roomFor);
    return [{ id: hub.id, name: hub.title?.trim() || hub.name, headAgentId: hub.id, members: [hub] }, ...departments];
  }
  return roots.map(roomFor);
}

export function buildOfficeSnapshot(input: {
  agents: OfficeAgentInput[];
  issues: OfficeIssueInput[];
  approvals: OfficeApprovalInput[];
  now?: Date;
}): OfficeSnapshot {
  const grouped = groupIntoRooms(input.agents);
  const columns = Math.max(1, Math.ceil(Math.sqrt(grouped.length)));

  const tasksByAgent = new Map<string, OfficeAgent["activeTasks"]>();
  for (const issue of input.issues) {
    if (issue.status !== "in_progress" || !issue.assigneeAgentId) continue;
    const list = tasksByAgent.get(issue.assigneeAgentId) ?? [];
    list.push({ id: issue.id, title: issue.title, identifier: issue.identifier ?? null });
    tasksByAgent.set(issue.assigneeAgentId, list);
  }
  const pending = input.approvals.filter((approval) => approval.status === "pending" || approval.status === "revision_requested");
  const waitingByAgent = new Map<string, number>();
  const approvalsByType: Record<string, number> = {};
  for (const approval of pending) {
    approvalsByType[approval.type] = (approvalsByType[approval.type] ?? 0) + 1;
    if (approval.requestedByAgentId) {
      waitingByAgent.set(approval.requestedByAgentId, (waitingByAgent.get(approval.requestedByAgentId) ?? 0) + 1);
    }
  }

  // Rows of rooms: each row is as deep as its deepest room.
  const depths = grouped.map((room) => Math.ceil(Math.max(room.members.length, 1) / DESKS_PER_ROW) * DESK_SPACING + ROOM_PADDING * 2);
  const rowDepths: number[] = [];
  grouped.forEach((_, index) => {
    const row = Math.floor(index / columns);
    rowDepths[row] = Math.max(rowDepths[row] ?? 0, depths[index]);
  });
  const totalWidth = columns * ROOM_WIDTH + (columns - 1) * ROOM_GAP;
  const totalDepth = rowDepths.reduce((sum, depth) => sum + depth, 0) + Math.max(rowDepths.length - 1, 0) * ROOM_GAP;

  const rooms: OfficeRoom[] = [];
  const agents: OfficeAgent[] = [];
  grouped.forEach((room, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const depth = rowDepths[row];
    const rowStart = rowDepths.slice(0, row).reduce((sum, value) => sum + value + ROOM_GAP, 0);
    const x = -totalWidth / 2 + column * (ROOM_WIDTH + ROOM_GAP) + ROOM_WIDTH / 2;
    const z = -totalDepth / 2 + rowStart + depth / 2;
    rooms.push({
      id: room.id,
      name: room.name,
      headAgentId: room.headAgentId,
      x,
      z,
      width: ROOM_WIDTH,
      depth,
      agentIds: room.members.map((member) => member.id),
    });
    room.members.forEach((member, deskIndex) => {
      const deskColumn = deskIndex % DESKS_PER_ROW;
      const deskRow = Math.floor(deskIndex / DESKS_PER_ROW);
      agents.push({
        id: member.id,
        name: member.name,
        title: member.title,
        role: member.role,
        status: normalizeStatus(member.status),
        roomId: room.id,
        isHead: member.id === room.headAgentId,
        x: x + (deskColumn - (DESKS_PER_ROW - 1) / 2) * DESK_SPACING,
        z: z - depth / 2 + ROOM_PADDING + DESK_SPACING / 2 + deskRow * DESK_SPACING,
        activeTasks: tasksByAgent.get(member.id) ?? [],
        waitingApprovals: waitingByAgent.get(member.id) ?? 0,
      });
    });
  });

  return {
    generatedAt: (input.now ?? new Date()).toISOString(),
    rooms,
    agents,
    director: {
      x: 0,
      z: totalDepth / 2 + ROOM_GAP + 2.5,
      pendingApprovals: pending.length,
      approvalsByType,
    },
    totals: {
      agents: agents.length,
      running: agents.filter((agent) => agent.status === "running").length,
      error: agents.filter((agent) => agent.status === "error").length,
      activeTasks: agents.reduce((sum, agent) => sum + agent.activeTasks.length, 0),
    },
  };
}

export type OfficeChangeKind = "started" | "finished" | "error" | "paused" | "waiting" | "approval" | "joined";

export interface OfficeChange {
  key: string;
  kind: OfficeChangeKind;
  agentId: string | null;
  text: string;
}

const taskName = (agent: OfficeAgent) => {
  const task = agent.activeTasks[0];
  if (!task) return null;
  return task.identifier ? `${task.identifier} ${task.title}` : task.title;
};

/**
 * What changed between two refreshes, as short Vietnamese lines for the
 * page's activity feed. The first snapshot reports nothing.
 */
export function diffSnapshots(previous: OfficeSnapshot | null, next: OfficeSnapshot): OfficeChange[] {
  if (!previous) return [];
  const before = new Map(previous.agents.map((agent) => [agent.id, agent]));
  const changes: OfficeChange[] = [];
  for (const agent of next.agents) {
    const old = before.get(agent.id);
    const key = (kind: string) => `${next.generatedAt}:${agent.id}:${kind}`;
    if (!old) {
      changes.push({ key: key("joined"), kind: "joined", agentId: agent.id, text: `${agent.name} vừa vào văn phòng` });
      continue;
    }
    if (old.status !== agent.status) {
      if (agent.status === "running") {
        const task = taskName(agent);
        changes.push({ key: key("started"), kind: "started", agentId: agent.id, text: task ? `${agent.name} bắt đầu làm ${task}` : `${agent.name} bắt đầu làm việc` });
      } else if (agent.status === "error") {
        changes.push({ key: key("error"), kind: "error", agentId: agent.id, text: `${agent.name} gặp lỗi` });
      } else if (agent.status === "paused") {
        changes.push({ key: key("paused"), kind: "paused", agentId: agent.id, text: `${agent.name} tạm dừng` });
      } else if (old.status === "running") {
        changes.push({ key: key("finished"), kind: "finished", agentId: agent.id, text: `${agent.name} xong lượt làm việc` });
      }
    }
    if (agent.waitingApprovals > old.waitingApprovals) {
      changes.push({ key: key("waiting"), kind: "waiting", agentId: agent.id, text: `${agent.name} mang yêu cầu tới bàn Giám đốc` });
    }
  }
  const added = next.director.pendingApprovals - previous.director.pendingApprovals;
  const fromAgents = changes.filter((change) => change.kind === "waiting").length;
  if (added > fromAgents) {
    changes.push({
      key: `${next.generatedAt}:director:approval`,
      kind: "approval",
      agentId: null,
      text: `${added - fromAgents} yêu cầu mới chờ duyệt`,
    });
  }
  return changes;
}
