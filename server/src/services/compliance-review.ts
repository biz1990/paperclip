import { and, eq } from "drizzle-orm";
import { agents, type Db } from "@paperclipai/db";
import type { IssueExecutionPolicy } from "@paperclipai/shared";
import { unprocessable } from "../errors.js";
import { normalizeIssueExecutionPolicy } from "./issue-execution-policy.js";

/** Error `details.code` when an agent tries to drop the compliance review. */
export const COMPLIANCE_REVIEW_REQUIRED_CODE = "compliance_review_required";

export const COMPLIANCE_REVIEW_REQUIRED_MESSAGE =
  "This company checks every agent task against its requirements. The compliance review stage cannot be removed by an agent.";

type AgentRow = { id: string; reportsTo: string | null; status: string };

/** True when the policy already has a review stage with this agent in it. */
export function hasComplianceReviewStage(
  policy: IssueExecutionPolicy | null | undefined,
  complianceAgentId: string,
): boolean {
  return Boolean(
    policy?.stages.some(
      (stage) =>
        stage.type === "review"
        && stage.participants.some(
          (participant) => participant.type === "agent" && participant.agentId === complianceAgentId,
        ),
    ),
  );
}

/**
 * Adds a review stage for the compliance agent, unless one is already there.
 * The stage goes after the other review stages and before any approval stage,
 * so department reviews run first and the board signs off last.
 */
export function withComplianceReviewStage(
  policy: IssueExecutionPolicy | null,
  complianceAgentId: string,
): IssueExecutionPolicy | null {
  if (hasComplianceReviewStage(policy, complianceAgentId)) return policy;
  const stages = [...(policy?.stages ?? [])];
  const firstApproval = stages.findIndex((stage) => stage.type === "approval");
  const insertAt = firstApproval === -1 ? stages.length : firstApproval;
  stages.splice(insertAt, 0, {
    type: "review",
    participants: [{ type: "agent", agentId: complianceAgentId }],
  } as IssueExecutionPolicy["stages"][number]);
  return normalizeIssueExecutionPolicy({
    ...(policy ?? { mode: "normal", commentRequired: true }),
    stages,
  });
}

/**
 * Decides whether a task assigned to `assigneeAgentId` gets the compliance
 * review, and returns the compliance agent's id when it does.
 *
 * No review when the company has no compliance agent, the agent is gone or
 * terminated, the task has no agent assignee, or the assignee is the
 * compliance agent or reports to it (the compliance team never reviews its
 * own work, and a reviewer can never be its own executor).
 */
export function pickComplianceReviewAgent(input: {
  complianceAgentId: string | null | undefined;
  assigneeAgentId: string | null | undefined;
  companyAgents: AgentRow[];
}): string | null {
  const complianceAgentId = input.complianceAgentId ?? null;
  if (!complianceAgentId || !input.assigneeAgentId) return null;
  const byId = new Map(input.companyAgents.map((agent) => [agent.id, agent]));
  const reviewer = byId.get(complianceAgentId);
  if (!reviewer || reviewer.status === "terminated") return null;
  let cursor: string | null = input.assigneeAgentId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    if (cursor === complianceAgentId) return null;
    seen.add(cursor);
    cursor = byId.get(cursor)?.reportsTo ?? null;
  }
  return complianceAgentId;
}

/**
 * The company's compliance agent comes from the caller (it reads the company
 * row it already loads), so the agent list is read only when the company has
 * one.
 */
export function complianceReviewService(db: Pick<Db, "select">) {
  async function reviewAgentForAssignee(
    companyId: string,
    complianceAgentId: string | null | undefined,
    assigneeAgentId: string | null | undefined,
  ): Promise<string | null> {
    if (!assigneeAgentId || !complianceAgentId) return null;
    const companyAgents = await db
      .select({ id: agents.id, reportsTo: agents.reportsTo, status: agents.status })
      .from(agents)
      .where(eq(agents.companyId, companyId));
    return pickComplianceReviewAgent({ complianceAgentId, assigneeAgentId, companyAgents });
  }

  return {
    /** Policy for a new task: the requested policy plus the compliance stage when it applies. */
    async policyForNewIssue(input: {
      companyId: string;
      complianceAgentId: string | null | undefined;
      assigneeAgentId: string | null | undefined;
      policy: IssueExecutionPolicy | null;
    }): Promise<IssueExecutionPolicy | null> {
      const reviewerId = await reviewAgentForAssignee(input.companyId, input.complianceAgentId, input.assigneeAgentId);
      return reviewerId ? withComplianceReviewStage(input.policy, reviewerId) : input.policy;
    },

    /**
     * Policy for an update. An agent may not drop the compliance stage; a
     * board user may. A task that is not yet in a review workflow and gets an
     * agent assignee picks the stage up as well.
     */
    async policyForUpdate(input: {
      companyId: string;
      complianceAgentId: string | null | undefined;
      actorIsAgent: boolean;
      previousPolicy: IssueExecutionPolicy | null;
      nextPolicy: IssueExecutionPolicy | null;
      policyExplicitlyChanged: boolean;
      assigneeAgentId: string | null | undefined;
      inReviewWorkflow: boolean;
    }): Promise<IssueExecutionPolicy | null> {
      const complianceAgentId = input.complianceAgentId ?? null;
      if (!complianceAgentId) return input.nextPolicy;
      if (
        input.actorIsAgent
        && input.policyExplicitlyChanged
        && hasComplianceReviewStage(input.previousPolicy, complianceAgentId)
        && !hasComplianceReviewStage(input.nextPolicy, complianceAgentId)
      ) {
        throw unprocessable(COMPLIANCE_REVIEW_REQUIRED_MESSAGE, { code: COMPLIANCE_REVIEW_REQUIRED_CODE });
      }
      if (input.inReviewWorkflow) return input.nextPolicy;
      if (!input.actorIsAgent && input.policyExplicitlyChanged) return input.nextPolicy;
      const reviewerId = await reviewAgentForAssignee(input.companyId, complianceAgentId, input.assigneeAgentId);
      return reviewerId ? withComplianceReviewStage(input.nextPolicy, reviewerId) : input.nextPolicy;
    },

    /** Validates a compliance agent choice in company settings. */
    async assertValidComplianceAgent(companyId: string, agentId: string): Promise<void> {
      const [agent] = await db
        .select({ id: agents.id, status: agents.status })
        .from(agents)
        .where(and(eq(agents.id, agentId), eq(agents.companyId, companyId)));
      if (!agent || agent.status === "terminated") {
        throw unprocessable("The compliance agent must be an active agent of this company");
      }
    },
  };
}
