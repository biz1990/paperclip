import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../errors.js";

const mockNotifyApprovalWork = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../services/approval-work-notifications.js", () => ({ notifyApprovalWork: mockNotifyApprovalWork }));
const mockLogActivity = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../services/activity-log.js", () => ({ logActivity: mockLogActivity }));

const { admitSecretUse, secretUseNeedsApproval, SECRET_USE_APPROVAL_REQUIRED_CODE } = await import(
  "../services/secret-use-approval.js"
);
const { classifySecretUseApprovalFailure, ConfigurationIncompleteFailure } = await import(
  "../services/heartbeat/run-preparation.js"
);

const secret = { id: "secret-1", companyId: "company-1", key: "CLIENT_DB_PASSWORD", name: "Client DB", requiresUseApproval: true };
const context = { actorType: "agent" as const, actorId: "agent-1", issueId: "issue-1", heartbeatRunId: "run-2", configPath: "env.DB" };

/**
 * A small fake of the query shapes admitSecretUse uses. Each `select` takes the
 * next queued result; updates and inserts return queued rows.
 */
function createDb(options: { selects: Array<Array<{ id: string }>>; updates?: Array<Array<{ id: string }>>; inserts?: Array<Array<{ id: string }>> }) {
  const selects = [...options.selects];
  const updates = [...(options.updates ?? [])];
  const inserts = [...(options.inserts ?? [])];
  const insertedValues: unknown[] = [];
  const chain = (result: () => unknown) => {
    const node: Record<string, unknown> = {};
    for (const method of ["from", "where", "orderBy", "limit", "for", "set", "returning", "values", "onConflictDoNothing"]) {
      node[method] = (value?: unknown) => {
        if (method === "values") insertedValues.push(value);
        return node;
      };
    }
    node.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve().then(result).then(resolve, reject);
    return node;
  };
  const db: Record<string, unknown> = {
    select: () => chain(() => selects.shift() ?? []),
    update: () => chain(() => updates.shift() ?? []),
    insert: () => chain(() => inserts.shift() ?? []),
  };
  db.transaction = async (callback: (tx: unknown) => Promise<unknown>) => callback(db);
  return { db: db as any, insertedValues };
}

describe("secret use approval", () => {
  beforeEach(() => {
    mockNotifyApprovalWork.mockClear();
    mockLogActivity.mockClear();
  });

  it("gates only agent reads of a secret marked for approval", () => {
    expect(secretUseNeedsApproval(secret, context)).toBe(true);
    expect(secretUseNeedsApproval({ requiresUseApproval: false }, context)).toBe(false);
    expect(secretUseNeedsApproval(secret, { ...context, actorType: "user" })).toBe(false);
    expect(secretUseNeedsApproval(secret, { ...context, actorId: null })).toBe(false);
    expect(secretUseNeedsApproval(secret, undefined)).toBe(false);
  });

  it("admits a run that already claimed an approval", async () => {
    const { db } = createDb({ selects: [[{ id: "approval-1" }]] });
    await expect(admitSecretUse(db, secret, context)).resolves.toEqual({ approvalId: "approval-1" });
  });

  it("claims an approved, unclaimed approval for a new run", async () => {
    const { db } = createDb({ selects: [[], [{ id: "approval-2" }]], updates: [[{ id: "approval-2" }]] });
    await expect(admitSecretUse(db, secret, context)).resolves.toEqual({ approvalId: "approval-2" });
  });

  it("opens a pending approval linked to the task and refuses the read", async () => {
    const { db, insertedValues } = createDb({ selects: [[], [], []], inserts: [[{ id: "approval-3" }], []] });

    await expect(admitSecretUse(db, secret, context)).rejects.toMatchObject({
      status: 403,
      details: { code: SECRET_USE_APPROVAL_REQUIRED_CODE, approvalId: "approval-3" },
    });
    expect(insertedValues[0]).toMatchObject({
      companyId: "company-1",
      type: "secret_use",
      requestedByAgentId: "agent-1",
      status: "pending",
      payload: { secretId: "secret-1", agentId: "agent-1", issueId: "issue-1", requestedForRunId: "run-2" },
    });
    expect(insertedValues[1]).toMatchObject({ issueId: "issue-1", approvalId: "approval-3" });
    expect(mockNotifyApprovalWork).toHaveBeenCalledTimes(1);
    expect(mockLogActivity).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      action: "approval.created",
      entityId: "approval-3",
      actorType: "agent",
      agentId: "agent-1",
    }));
  });

  it("reuses an open approval instead of opening a second one", async () => {
    const { db, insertedValues } = createDb({ selects: [[], [], [{ id: "approval-open" }]] });

    await expect(admitSecretUse(db, secret, context)).rejects.toMatchObject({
      details: { approvalId: "approval-open" },
    });
    expect(insertedValues).toEqual([]);
    expect(mockLogActivity).not.toHaveBeenCalled();
  });

  it("turns the refusal into a named configuration blocker for the run", () => {
    const error = new HttpError(403, "needs approval", { code: SECRET_USE_APPROVAL_REQUIRED_CODE, approvalId: "approval-3" });
    const classified = classifySecretUseApprovalFailure(error, { companyId: "company-1", agentId: "agent-1", issueId: "issue-1" });

    expect(classified).toBeInstanceOf(ConfigurationIncompleteFailure);
    expect((classified as InstanceType<typeof ConfigurationIncompleteFailure>).resultJson).toMatchObject({
      configurationIncomplete: {
        reason: SECRET_USE_APPROVAL_REQUIRED_CODE,
        approvalId: "approval-3",
        actionUrl: "/approvals/approval-3",
      },
    });
    const other = new HttpError(422, "Secret is not active", { code: "secret_inactive" });
    expect(classifySecretUseApprovalFailure(other, { companyId: "company-1", agentId: "agent-1", issueId: null })).toBe(other);
  });
});
