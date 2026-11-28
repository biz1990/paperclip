import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";
import { OFFICE_DATA_KEY } from "./manifest.js";
import { buildOfficeSnapshot } from "./office-model.js";

const LIST_LIMIT = 500;

const plugin = definePlugin({
  async setup(ctx) {
    // One read for the whole scene: agents, in-progress tasks, open approvals.
    ctx.data.register(OFFICE_DATA_KEY, async (params) => {
      const companyId = typeof params.companyId === "string" ? params.companyId : "";
      if (!companyId) throw new Error("companyId is required");
      const [agents, issues, pending, revision] = await Promise.all([
        ctx.agents.list({ companyId, limit: LIST_LIMIT, offset: 0 }),
        ctx.issues.list({ companyId, status: "in_progress", limit: LIST_LIMIT, offset: 0 }),
        ctx.approvals.list({ companyId, status: "pending" }),
        ctx.approvals.list({ companyId, status: "revision_requested" }),
      ]);
      return buildOfficeSnapshot({
        agents: agents.map((agent) => ({
          id: agent.id,
          name: agent.name,
          title: agent.title ?? null,
          role: agent.role,
          status: agent.status,
          reportsTo: agent.reportsTo ?? null,
        })),
        issues: issues.map((issue) => ({
          id: issue.id,
          title: issue.title,
          identifier: issue.identifier ?? null,
          status: issue.status,
          assigneeAgentId: issue.assigneeAgentId ?? null,
        })),
        approvals: [...pending, ...revision].map((approval) => ({
          id: approval.id,
          type: approval.type,
          status: approval.status,
          requestedByAgentId: approval.requestedByAgentId ?? null,
        })),
      });
    });
    ctx.logger.info("3D office plugin ready");
  },

  async onHealth() {
    return { status: "ok", message: "3D office plugin ready" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
