import { eq } from "drizzle-orm";
import { companies, type Db } from "@paperclipai/db";
import { unprocessable } from "../errors.js";

/** Error `details.code` when a company requires a reason and none was given. */
export const DECISION_REASON_REQUIRED_CODE = "decision_reason_required";

export const DECISION_REASON_REQUIRED_MESSAGE =
  "This company requires a reason to reject a request or ask for a revision. Add a decision note.";

export function hasDecisionReason(note: string | null | undefined): note is string {
  return typeof note === "string" && note.trim().length > 0;
}

/**
 * Rejections and revision requests send work back to the requesting agent.
 * When the company turns on `requireDecisionReasonForRejections`, the board
 * user must say why, so the agent knows what to redo. Approvals never need it.
 */
export async function assertDecisionReasonGiven(
  db: Pick<Db, "select">,
  companyId: string,
  note: string | null | undefined,
): Promise<void> {
  if (hasDecisionReason(note)) return;
  const [company] = await db
    .select({ requireDecisionReason: companies.requireDecisionReasonForRejections })
    .from(companies)
    .where(eq(companies.id, companyId));
  if (company?.requireDecisionReason) {
    throw unprocessable(DECISION_REASON_REQUIRED_MESSAGE, { code: DECISION_REASON_REQUIRED_CODE });
  }
}
