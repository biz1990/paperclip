import type { Company } from "@paperclipai/shared";
import { useCompany } from "../context/CompanyContext";

/** Whether this company needs a decision note to reject or ask for a revision. */
export function companyRequiresDecisionReason(
  company: Pick<Company, "requireDecisionReasonForRejections"> | null | undefined,
): boolean {
  return company?.requireDecisionReasonForRejections === true;
}

/**
 * One-click Reject buttons cannot carry a note. When the company requires one,
 * they open the approval page instead, where the note is written.
 */
export function useDecisionReasonRequired(companyId: string | null | undefined): boolean {
  const { companies } = useCompany();
  if (!companyId) return false;
  return companyRequiresDecisionReason(companies.find((company) => company.id === companyId));
}

export function approvalReasonPath(approvalId: string): string {
  return `/approvals/${approvalId}?decide=reject`;
}
