import { describe, expect, it } from "vitest";
import {
  addApprovalCommentSchema,
  changeRequestPayloadSchema,
  requestApprovalRevisionSchema,
  resolveApprovalSchema,
} from "./approval.js";

describe("approval validators", () => {
  it("passes real line breaks through unchanged", () => {
    expect(addApprovalCommentSchema.parse({ body: "Looks good\n\nApproved." }).body)
      .toBe("Looks good\n\nApproved.");
    expect(resolveApprovalSchema.parse({ decisionNote: "Decision\n\nApproved." }).decisionNote)
      .toBe("Decision\n\nApproved.");
  });

  it("accepts null and omitted optional decision notes", () => {
    expect(resolveApprovalSchema.parse({ decisionNote: null }).decisionNote).toBeNull();
    expect(resolveApprovalSchema.parse({}).decisionNote).toBeUndefined();
    expect(requestApprovalRevisionSchema.parse({ decisionNote: null }).decisionNote).toBeNull();
    expect(requestApprovalRevisionSchema.parse({}).decisionNote).toBeUndefined();
  });

  it("normalizes escaped line breaks in approval comments and decision notes", () => {
    expect(addApprovalCommentSchema.parse({ body: "Looks good\\n\\nApproved." }).body)
      .toBe("Looks good\n\nApproved.");
    expect(resolveApprovalSchema.parse({ decisionNote: "Decision\\n\\nApproved." }).decisionNote)
      .toBe("Decision\n\nApproved.");
    expect(requestApprovalRevisionSchema.parse({ decisionNote: "Decision\\r\\nRevise." }).decisionNote)
      .toBe("Decision\nRevise.");
  });

  it("accepts a complete change request payload and keeps unknown keys", () => {
    const parsed = changeRequestPayloadSchema.parse({
      title: "Add Zalo login",
      summary: "The client wants Zalo login on the sign-in screen.",
      changeKind: "add",
      requestedBy: "Client PM",
      scopeImpact: "New OAuth provider, one new screen state.",
      affectedIssueIds: ["5d6c1a54-6a4f-4f33-9c2a-6a8e5f0c9d11"],
      effortHours: 16,
      costCents: 400000000,
      currency: "VND",
      currentDueDate: "2026-12-15",
      proposedDueDate: "2026-12-22",
      futureField: true,
    });
    expect(parsed.futureField).toBe(true);
    expect(parsed.costCents).toBe(400000000);
  });

  it("refuses a change request without its summary or scope impact, or with a bad date or currency", () => {
    expect(changeRequestPayloadSchema.safeParse({ title: "x", summary: "y" }).success).toBe(false);
    expect(changeRequestPayloadSchema.safeParse({ title: "x", summary: " ", scopeImpact: "z" }).success).toBe(false);
    expect(changeRequestPayloadSchema.safeParse({ title: "x", summary: "y", scopeImpact: "z", proposedDueDate: "22/12/2026" }).success).toBe(false);
    expect(changeRequestPayloadSchema.safeParse({ title: "x", summary: "y", scopeImpact: "z", currency: "dong" }).success).toBe(false);
    expect(changeRequestPayloadSchema.safeParse({ title: "x", summary: "y", scopeImpact: "z", costCents: -1 }).success).toBe(false);
  });
});
