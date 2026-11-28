import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { approvals, issueApprovals, type Db } from "@paperclipai/db";
import { HttpError } from "../errors.js";
import { notifyApprovalWork } from "./approval-work-notifications.js";
import { logActivity } from "./activity-log.js";

/** Error `details.code` when an agent run needs the board to approve a secret use. */
export const SECRET_USE_APPROVAL_REQUIRED_CODE = "secret_use_approval_required";

export const SECRET_USE_APPROVAL_TYPE = "secret_use";

/** The secret service runs on the root database or inside a transaction. */
type SecretUseDb = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface SecretUseSecret {
  id: string;
  companyId: string;
  key: string;
  name: string;
  requiresUseApproval?: boolean | null;
}

export interface SecretUseContext {
  actorType?: string | null;
  actorId?: string | null;
  issueId?: string | null;
  heartbeatRunId?: string | null;
  configPath?: string | null;
}

/** Only agent reads of a secret marked for approval are gated. Board reads are not. */
export function secretUseNeedsApproval(
  secret: Pick<SecretUseSecret, "requiresUseApproval">,
  context: SecretUseContext | null | undefined,
): context is SecretUseContext & { actorId: string } {
  return secret.requiresUseApproval === true && context?.actorType === "agent" && typeof context.actorId === "string"
    && context.actorId.length > 0;
}

export function secretUseApprovalRequiredError(approvalId: string, secretName: string) {
  return new HttpError(
    403,
    `The board must approve each use of the secret "${secretName}". An approval request is waiting on the task.`,
    { code: SECRET_USE_APPROVAL_REQUIRED_CODE, approvalId },
  );
}

function sameUse(companyId: string, secretId: string, agentId: string, issueId: string | null): SQL {
  return and(
    eq(approvals.companyId, companyId),
    eq(approvals.type, SECRET_USE_APPROVAL_TYPE),
    sql`${approvals.payload} ->> 'secretId' = ${secretId}`,
    sql`${approvals.payload} ->> 'agentId' = ${agentId}`,
    issueId
      ? sql`${approvals.payload} ->> 'issueId' = ${issueId}`
      : sql`${approvals.payload} ->> 'issueId' is null`,
  )!;
}

/**
 * Admit one agent run's use of a secret that requires approval.
 *
 * - An approval this run already claimed admits every later read in the run.
 * - Otherwise the run claims the oldest approved, unclaimed approval for the
 *   same secret, agent and task. A claim is single-use: the next run asks again.
 * - Otherwise it opens (or reuses) a pending `secret_use` approval linked to
 *   the task and refuses the read. Approving it wakes the agent on the task.
 */
export async function admitSecretUse(
  db: SecretUseDb,
  secret: SecretUseSecret,
  context: SecretUseContext & { actorId: string },
): Promise<{ approvalId: string }> {
  const agentId = context.actorId;
  const issueId = context.issueId ?? null;
  const runId = context.heartbeatRunId ?? null;
  const use = sameUse(secret.companyId, secret.id, agentId, issueId);

  if (runId) {
    const [claimedByRun] = await db
      .select({ id: approvals.id })
      .from(approvals)
      .where(and(use, eq(approvals.status, "approved"), sql`${approvals.payload} ->> 'consumedByRunId' = ${runId}`))
      .limit(1);
    if (claimedByRun) return { approvalId: claimedByRun.id };
  }

  const claimed = await db.transaction(async (tx) => {
    const [candidate] = await tx
      .select({ id: approvals.id })
      .from(approvals)
      .where(and(use, eq(approvals.status, "approved"), sql`${approvals.payload} ->> 'consumedAt' is null`))
      .orderBy(asc(approvals.decidedAt))
      .limit(1)
      .for("update", { skipLocked: true });
    if (!candidate) return null;
    const now = new Date();
    const [row] = await tx
      .update(approvals)
      .set({
        payload: sql`${approvals.payload} || ${JSON.stringify({ consumedAt: now.toISOString(), consumedByRunId: runId })}::jsonb`,
        updatedAt: now,
      })
      .where(and(eq(approvals.id, candidate.id), sql`${approvals.payload} ->> 'consumedAt' is null`))
      .returning({ id: approvals.id });
    return row ?? null;
  });
  if (claimed) return { approvalId: claimed.id };

  const opened = await db.transaction(async (tx) => {
    const [open] = await tx
      .select({ id: approvals.id })
      .from(approvals)
      .where(and(use, inArray(approvals.status, ["pending", "revision_requested"])))
      .limit(1);
    if (open) return { id: open.id, created: false };
    await notifyApprovalWork(tx, secret.companyId, issueId ? { issueIds: [issueId] } : undefined);
    const [created] = await tx
      .insert(approvals)
      .values({
        companyId: secret.companyId,
        type: SECRET_USE_APPROVAL_TYPE,
        requestedByAgentId: agentId,
        status: "pending",
        payload: {
          title: `Use secret ${secret.name}`,
          summary: `An agent run needs the secret "${secret.name}" (${secret.key}). Approve to let one run use it.`,
          secretId: secret.id,
          secretKey: secret.key,
          secretName: secret.name,
          agentId,
          issueId,
          configPath: context.configPath ?? null,
          requestedForRunId: runId,
        },
      })
      .returning({ id: approvals.id });
    if (issueId) {
      await tx
        .insert(issueApprovals)
        .values({ companyId: secret.companyId, issueId, approvalId: created.id, linkedByAgentId: agentId })
        .onConflictDoNothing();
    }
    return { id: created.id, created: true };
  });
  if (opened.created) {
    // A new request is a governed mutation: record it, which also tells plugins (for example board notifications).
    await logActivity(db as Db, {
      companyId: secret.companyId,
      actorType: "agent",
      actorId: agentId,
      agentId,
      action: "approval.created",
      entityType: "approval",
      entityId: opened.id,
      details: { type: SECRET_USE_APPROVAL_TYPE, issueIds: issueId ? [issueId] : [], secretKey: secret.key },
    });
  }
  throw secretUseApprovalRequiredError(opened.id, secret.name);
}

