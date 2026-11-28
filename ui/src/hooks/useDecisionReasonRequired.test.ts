import { describe, expect, it } from "vitest";
import { approvalReasonPath, companyRequiresDecisionReason } from "./useDecisionReasonRequired";

describe("companyRequiresDecisionReason", () => {
  it("is true only when the company turned the setting on", () => {
    expect(companyRequiresDecisionReason({ requireDecisionReasonForRejections: true })).toBe(true);
    expect(companyRequiresDecisionReason({ requireDecisionReasonForRejections: false })).toBe(false);
    expect(companyRequiresDecisionReason({})).toBe(false);
    expect(companyRequiresDecisionReason(null)).toBe(false);
  });

  it("sends a one-click reject to the approval page", () => {
    expect(approvalReasonPath("approval-1")).toBe("/approvals/approval-1?decide=reject");
  });
});
