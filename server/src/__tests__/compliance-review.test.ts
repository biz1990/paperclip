import { describe, expect, it } from "vitest";
import {
  COMPLIANCE_REVIEW_REQUIRED_CODE,
  complianceReviewService,
  hasComplianceReviewStage,
  pickComplianceReviewAgent,
  withComplianceReviewStage,
} from "../services/compliance-review.js";
import { normalizeIssueExecutionPolicy } from "../services/issue-execution-policy.js";

const COMPLIANCE = "11111111-1111-4111-8111-111111111111";
const REVIEWER = "22222222-2222-4222-8222-222222222222";
const DEV_LEAD = "33333333-3333-4333-8333-333333333333";
const DEV = "44444444-4444-4444-8444-444444444444";
const UX = "55555555-5555-4555-8555-555555555555";

const companyAgents = [
  { id: COMPLIANCE, reportsTo: null, status: "idle" },
  { id: REVIEWER, reportsTo: COMPLIANCE, status: "idle" },
  { id: DEV_LEAD, reportsTo: null, status: "idle" },
  { id: DEV, reportsTo: DEV_LEAD, status: "running" },
  { id: UX, reportsTo: DEV_LEAD, status: "idle" },
];

/** Each `select` resolves to the next queued row set. */
function createDb(selects: unknown[][]) {
  const queue = [...selects];
  const chain = () => {
    const node: Record<string, unknown> = {};
    for (const method of ["from", "where"]) node[method] = () => node;
    node.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(queue.shift() ?? []).then(resolve, reject);
    return node;
  };
  return { select: () => chain() } as any;
}

describe("compliance review stage", () => {
  it("adds a review stage for the compliance agent to a task with no policy", () => {
    const policy = withComplianceReviewStage(null, COMPLIANCE);
    expect(policy?.stages).toHaveLength(1);
    expect(policy?.stages[0]).toMatchObject({
      type: "review",
      participants: [{ type: "agent", agentId: COMPLIANCE }],
    });
    expect(hasComplianceReviewStage(policy, COMPLIANCE)).toBe(true);
  });

  it("puts the compliance review after department reviews and before the board approval", () => {
    const requested = normalizeIssueExecutionPolicy({
      stages: [
        { type: "review", participants: [{ type: "agent", agentId: UX }] },
        { type: "approval", participants: [{ type: "user", userId: "board-user" }] },
      ],
    });
    const policy = withComplianceReviewStage(requested, COMPLIANCE);
    expect(policy?.stages.map((stage) => [stage.type, stage.participants[0]?.agentId ?? stage.participants[0]?.userId]))
      .toEqual([["review", UX], ["review", COMPLIANCE], ["approval", "board-user"]]);
  });

  it("does not add a second stage when the agent is already a reviewer", () => {
    const requested = normalizeIssueExecutionPolicy({
      stages: [{ type: "review", participants: [{ type: "agent", agentId: COMPLIANCE }] }],
    });
    expect(withComplianceReviewStage(requested, COMPLIANCE)).toBe(requested);
  });

  it("keeps the rest of the policy", () => {
    const requested = normalizeIssueExecutionPolicy({ maxReviewRounds: 2, stages: [] });
    expect(withComplianceReviewStage(requested, COMPLIANCE)).toMatchObject({ maxReviewRounds: 2 });
  });
});

describe("who gets a compliance review", () => {
  it("reviews tasks of agents outside the compliance team", () => {
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: DEV, companyAgents })).toBe(COMPLIANCE);
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: DEV_LEAD, companyAgents })).toBe(COMPLIANCE);
  });

  it("skips the compliance agent and anyone who reports to it", () => {
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: COMPLIANCE, companyAgents })).toBeNull();
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: REVIEWER, companyAgents })).toBeNull();
  });

  it("skips tasks with no agent, no compliance agent, or a terminated compliance agent", () => {
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: null, companyAgents })).toBeNull();
    expect(pickComplianceReviewAgent({ complianceAgentId: null, assigneeAgentId: DEV, companyAgents })).toBeNull();
    expect(pickComplianceReviewAgent({ complianceAgentId: "missing", assigneeAgentId: DEV, companyAgents })).toBeNull();
    const terminated = companyAgents.map((agent) => agent.id === COMPLIANCE ? { ...agent, status: "terminated" } : agent);
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: DEV, companyAgents: terminated })).toBeNull();
  });

  it("stops on a reporting loop", () => {
    const looped = [
      { id: DEV, reportsTo: DEV_LEAD, status: "idle" },
      { id: DEV_LEAD, reportsTo: DEV, status: "idle" },
      { id: COMPLIANCE, reportsTo: null, status: "idle" },
    ];
    expect(pickComplianceReviewAgent({ complianceAgentId: COMPLIANCE, assigneeAgentId: DEV, companyAgents: looped })).toBe(COMPLIANCE);
  });
});

describe("complianceReviewService", () => {
  it("adds the stage to a new agent task when the company has a compliance agent", async () => {
    const service = complianceReviewService(createDb([companyAgents]));
    const policy = await service.policyForNewIssue({ companyId: "company-1", complianceAgentId: COMPLIANCE, assigneeAgentId: DEV, policy: null });
    expect(hasComplianceReviewStage(policy, COMPLIANCE)).toBe(true);
  });

  it("leaves a new task alone when the company has no compliance agent", async () => {
    const service = complianceReviewService(createDb([]));
    await expect(service.policyForNewIssue({ companyId: "company-1", complianceAgentId: null, assigneeAgentId: DEV, policy: null })).resolves.toBeNull();
  });

  it("refuses an agent that tries to remove the compliance stage", async () => {
    const service = complianceReviewService(createDb([]));
    await expect(service.policyForUpdate({
      companyId: "company-1",
      complianceAgentId: COMPLIANCE,
      actorIsAgent: true,
      previousPolicy: withComplianceReviewStage(null, COMPLIANCE),
      nextPolicy: null,
      policyExplicitlyChanged: true,
      assigneeAgentId: DEV,
      inReviewWorkflow: false,
    })).rejects.toMatchObject({ status: 422, details: { code: COMPLIANCE_REVIEW_REQUIRED_CODE } });
  });

  it("lets a board user remove the compliance stage", async () => {
    const service = complianceReviewService(createDb([]));
    await expect(service.policyForUpdate({
      companyId: "company-1",
      complianceAgentId: COMPLIANCE,
      actorIsAgent: false,
      previousPolicy: withComplianceReviewStage(null, COMPLIANCE),
      nextPolicy: null,
      policyExplicitlyChanged: true,
      assigneeAgentId: DEV,
      inReviewWorkflow: false,
    })).resolves.toBeNull();
  });

  it("adds the stage when an unassigned task gets an agent", async () => {
    const service = complianceReviewService(createDb([companyAgents]));
    const policy = await service.policyForUpdate({
      companyId: "company-1",
      complianceAgentId: COMPLIANCE,
      actorIsAgent: true,
      previousPolicy: null,
      nextPolicy: null,
      policyExplicitlyChanged: false,
      assigneeAgentId: DEV,
      inReviewWorkflow: false,
    });
    expect(hasComplianceReviewStage(policy, COMPLIANCE)).toBe(true);
  });

  it("does not change the policy of a task already in review", async () => {
    const service = complianceReviewService(createDb([]));
    await expect(service.policyForUpdate({
      companyId: "company-1",
      complianceAgentId: COMPLIANCE,
      actorIsAgent: true,
      previousPolicy: null,
      nextPolicy: null,
      policyExplicitlyChanged: false,
      assigneeAgentId: DEV,
      inReviewWorkflow: true,
    })).resolves.toBeNull();
  });

  it("rejects a compliance agent from another company", async () => {
    const service = complianceReviewService(createDb([[]]));
    await expect(service.assertValidComplianceAgent("company-1", COMPLIANCE)).rejects.toMatchObject({ status: 422 });
  });
});
