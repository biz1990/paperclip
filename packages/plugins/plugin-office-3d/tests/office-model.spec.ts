import { describe, expect, it } from "vitest";
import { buildOfficeSnapshot, diffSnapshots, groupIntoRooms, type OfficeAgentInput } from "../src/office-model.js";

const agent = (id: string, reportsTo: string | null, extra: Partial<OfficeAgentInput> = {}): OfficeAgentInput => ({
  id,
  name: id,
  title: null,
  role: "general",
  status: "idle",
  reportsTo,
  ...extra,
});

const agency = [
  agent("analysis-lead", null, { title: "Head of Requirements Analysis" }),
  agent("app-dev-lead", "analysis-lead", { title: "Head of Application Development" }),
  agent("app-developer", "app-dev-lead", { status: "running" }),
  agent("ux-lead", "analysis-lead", { title: "Head of User Experience" }),
  agent("uat-tester", "ux-lead"),
  agent("old-agent", "analysis-lead", { status: "terminated" }),
];

describe("office model", () => {
  it("makes one room per department under a single root, plus the root's room", () => {
    const rooms = groupIntoRooms(agency);
    expect(rooms.map((room) => room.name)).toEqual([
      "Head of Requirements Analysis",
      "Head of Application Development",
      "Head of User Experience",
    ]);
    expect(rooms[1].members.map((member) => member.id)).toEqual(["app-dev-lead", "app-developer"]);
    expect(rooms.flatMap((room) => room.members.map((member) => member.id))).not.toContain("old-agent");
  });

  it("makes one room per root when there is no single hub", () => {
    const rooms = groupIntoRooms([agent("a", null), agent("b", null), agent("b1", "b")]);
    expect(rooms.map((room) => room.id)).toEqual(["a", "b"]);
    expect(rooms[1].members.map((member) => member.id)).toEqual(["b", "b1"]);
  });

  it("survives a reporting cycle and an unknown manager", () => {
    const rooms = groupIntoRooms([agent("x", "y"), agent("y", "x"), agent("z", "missing")]);
    expect(rooms.map((room) => room.id)).toEqual(["z"]);
  });

  it("places every agent inside its room and counts tasks and approvals", () => {
    const snapshot = buildOfficeSnapshot({
      agents: agency,
      issues: [
        { id: "i1", title: "Build login", identifier: "AG-1", status: "in_progress", assigneeAgentId: "app-developer" },
        { id: "i2", title: "Done work", status: "done", assigneeAgentId: "app-developer" },
      ],
      approvals: [
        { id: "a1", type: "change_request", status: "pending", requestedByAgentId: "ux-lead" },
        { id: "a2", type: "secret_use", status: "revision_requested", requestedByAgentId: "app-developer" },
        { id: "a3", type: "hire_agent", status: "approved", requestedByAgentId: "analysis-lead" },
      ],
      now: new Date("2026-11-28T00:00:00.000Z"),
    });

    expect(snapshot.agents).toHaveLength(5);
    for (const placed of snapshot.agents) {
      const room = snapshot.rooms.find((entry) => entry.id === placed.roomId)!;
      expect(Math.abs(placed.x - room.x)).toBeLessThan(room.width / 2);
      expect(Math.abs(placed.z - room.z)).toBeLessThan(room.depth / 2);
    }
    const developer = snapshot.agents.find((entry) => entry.id === "app-developer")!;
    expect(developer.activeTasks).toEqual([{ id: "i1", title: "Build login", identifier: "AG-1" }]);
    expect(developer.waitingApprovals).toBe(1);
    expect(snapshot.director.pendingApprovals).toBe(2);
    expect(snapshot.director.approvalsByType).toEqual({ change_request: 1, secret_use: 1 });
    expect(snapshot.totals).toEqual({ agents: 5, running: 1, error: 0, activeTasks: 1 });
    // The board's desk sits in front of every room.
    for (const room of snapshot.rooms) expect(snapshot.director.z).toBeGreaterThan(room.z + room.depth / 2);
  });

  it("keeps rooms from overlapping", () => {
    const many = [agent("root", null), ...Array.from({ length: 7 }, (_, i) => agent(`head-${i}`, "root")),
      ...Array.from({ length: 9 }, (_, i) => agent(`member-${i}`, "head-0"))];
    const { rooms } = buildOfficeSnapshot({ agents: many, issues: [], approvals: [] });
    for (const a of rooms) {
      for (const b of rooms) {
        if (a === b) continue;
        const apartX = Math.abs(a.x - b.x) >= (a.width + b.width) / 2;
        const apartZ = Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2;
        expect(apartX || apartZ).toBe(true);
      }
    }
  });
});

describe("office changes", () => {
  const base = buildOfficeSnapshot({
    agents: agency,
    issues: [{ id: "i1", title: "Build login", identifier: "AG-1", status: "in_progress", assigneeAgentId: "app-developer" }],
    approvals: [],
    now: new Date("2026-11-28T00:00:00.000Z"),
  });

  it("reports nothing for the first snapshot", () => {
    expect(diffSnapshots(null, base)).toEqual([]);
  });

  it("reports starts, errors, new requests, and new agents in Vietnamese", () => {
    const next = buildOfficeSnapshot({
      agents: [
        ...agency.map((entry) =>
          entry.id === "uat-tester" ? { ...entry, status: "running" } : entry.id === "app-developer" ? { ...entry, status: "error" } : entry),
        agent("new-agent", "ux-lead", { name: "Designer" }),
      ],
      issues: [],
      approvals: [
        { id: "a1", type: "change_request", status: "pending", requestedByAgentId: "ux-lead" },
        { id: "a2", type: "budget_override_required", status: "pending", requestedByAgentId: null },
      ],
      now: new Date("2026-11-28T00:00:15.000Z"),
    });
    const texts = diffSnapshots(base, next).map((change) => [change.kind, change.text]);
    expect(texts).toEqual(expect.arrayContaining([
      ["started", "uat-tester bắt đầu làm việc"],
      ["error", "app-developer gặp lỗi"],
      ["waiting", "ux-lead mang yêu cầu tới bàn Giám đốc"],
      ["joined", "Designer vừa vào văn phòng"],
      ["approval", "1 yêu cầu mới chờ duyệt"],
    ]));
  });
});
