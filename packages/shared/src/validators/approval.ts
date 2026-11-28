import { z } from "zod";
import { APPROVAL_TYPES } from "../constants.js";
import { multilineTextSchema } from "./text.js";

export const createApprovalSchema = z.object({
  type: z.enum(APPROVAL_TYPES),
  requestedByAgentId: z.string().guid().optional().nullable(),
  payload: z.record(z.string(), z.unknown()),
  issueIds: z.array(z.string().guid()).optional(),
});

export type CreateApproval = z.infer<typeof createApprovalSchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

/**
 * A client's request to add, remove, or change scope after work started.
 * The change manager files it; approving it lets the team version the
 * requirements and replan. Unknown keys pass through for forward compatibility.
 */
export const changeRequestPayloadSchema = z.looseObject({
  title: z.string().trim().min(1).max(200),
  summary: multilineTextSchema.pipe(z.string().trim().min(1).max(8000)),
  changeKind: z.enum(["add", "remove", "modify"]).optional(),
  requestedBy: z.string().trim().min(1).max(200).optional(),
  scopeImpact: multilineTextSchema.pipe(z.string().trim().min(1).max(8000)),
  affectedIssueIds: z.array(z.string().guid()).max(100).optional(),
  effortHours: z.number().nonnegative().max(100000).optional(),
  costCents: z.number().int().nonnegative().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/, "Use an ISO 4217 code such as VND or USD").optional(),
  currentDueDate: isoDate.optional(),
  proposedDueDate: isoDate.optional(),
  requirementsIssueId: z.string().guid().optional(),
  requirementsDocumentKey: z.string().trim().min(1).max(100).optional(),
  requirementsBaseRevisionId: z.string().min(1).optional(),
  risks: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
});

export type ChangeRequestPayload = z.infer<typeof changeRequestPayloadSchema>;

export const resolveApprovalSchema = z.object({
  decisionNote: multilineTextSchema.optional().nullable(),
});

export type ResolveApproval = z.infer<typeof resolveApprovalSchema>;

export const requestApprovalRevisionSchema = z.object({
  decisionNote: multilineTextSchema.optional().nullable(),
});

export type RequestApprovalRevision = z.infer<typeof requestApprovalRevisionSchema>;

/** Withdraw an open approval because it is out of date. Never an approval. */
export const cancelApprovalSchema = z.object({
  reason: z.string().trim().max(4000).optional().nullable(),
}).strict();

export type CancelApproval = z.infer<typeof cancelApprovalSchema>;

export const resubmitApprovalSchema = z.object({
  payload: z.record(z.string(), z.unknown()).optional(),
});

export type ResubmitApproval = z.infer<typeof resubmitApprovalSchema>;

export const addApprovalCommentSchema = z.object({
  body: multilineTextSchema.pipe(z.string().min(1)),
});

export type AddApprovalComment = z.infer<typeof addApprovalCommentSchema>;
