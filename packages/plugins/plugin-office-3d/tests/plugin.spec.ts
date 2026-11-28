import { describe, expect, it } from "vitest";
import { createTestHarness } from "@paperclipai/plugin-sdk/testing";
import manifest from "../src/manifest.js";
import plugin from "../src/worker.js";
import type { OfficeSnapshot } from "../src/office-model.js";

describe("3D office plugin", () => {
  it("declares a read-only company page", () => {
    expect(manifest.capabilities).toEqual(["ui.page.register", "agents.read", "issues.read", "approvals.read"]);
    expect(manifest.ui?.slots).toContainEqual(expect.objectContaining({ type: "page", routePath: "office", exportName: "OfficePage" }));
  });

  it("serves an office snapshot from host agents, tasks, and approvals", async () => {
    const harness = createTestHarness({ manifest });
    const now = new Date();
    harness.seed({
      agents: [
        { id: "lead", companyId: "company-1", name: "Lead", title: "Head of Analysis", role: "pm", status: "idle", reportsTo: null, createdAt: now, updatedAt: now },
        { id: "dev", companyId: "company-1", name: "Dev", title: null, role: "engineer", status: "running", reportsTo: "lead", createdAt: now, updatedAt: now },
        { id: "other", companyId: "company-2", name: "Other", title: null, role: "engineer", status: "running", reportsTo: null, createdAt: now, updatedAt: now },
      ] as never,
      issues: [
        { id: "issue-1", companyId: "company-1", title: "Build it", identifier: "AG-1", status: "in_progress", assigneeAgentId: "dev", createdAt: now, updatedAt: now },
      ] as never,
      approvals: [
        { id: "ap-1", companyId: "company-1", type: "change_request", status: "pending", requestedByAgentId: "dev", payload: {}, createdAt: now, updatedAt: now },
      ] as never,
    });
    await plugin.definition.setup(harness.ctx);

    const snapshot = await harness.getData<OfficeSnapshot>("office", { companyId: "company-1" });

    expect(snapshot.agents.map((agent) => agent.id).sort()).toEqual(["dev", "lead"]);
    expect(snapshot.agents.find((agent) => agent.id === "dev")).toMatchObject({ status: "running", waitingApprovals: 1 });
    expect(snapshot.director.pendingApprovals).toBe(1);
  });

  it("refuses a request without a company", async () => {
    const harness = createTestHarness({ manifest });
    await plugin.definition.setup(harness.ctx);
    await expect(harness.getData("office", {})).rejects.toThrow(/companyId/);
  });
});
