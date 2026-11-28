---
name: change-request
description: Handle a client's request to add, remove, or change features or UI after work started. Assess scope, effort, cost, and dates, file a change_request approval for the board, and after approval save a new version of the requirements and replan.
key: paperclipai/optional/product/change-request
recommendedForRoles:
  - pm
  - general
tags:
  - change-management
  - scope
  - requirements
  - approvals
  - client-delivery
---

# Change Request

A client may change their mind after work starts. A change goes through one controlled path: assess it, let the board decide, then version the requirements. No developer starts changed work before the board approves it.

## When to use

- A client asks to add, remove, or change a feature, a screen, or a behavior on a project that already has approved requirements.
- An account lead, a developer, or the UX team reports that the client expects something the requirements do not say.

## When not to use

- The project has no approved requirements yet. Send the request to the analysis lead as normal intake.
- The item is a defect: the build does not match the approved requirements. That is a fix, not a change. Send it to the development lead.

## 1. Understand the change

1. Read the client's message in full, the current `requirements` document on the project's root task, and its revision history.
2. Write the change in one or two sentences, in the client's words. Name its kind: **add**, **remove**, or **modify**.
3. If the request is unclear, ask the account lead to get answers from the client. Do not guess.

## 2. Assess the impact

- **Tasks hit:** list the open and finished tasks the change touches.
- **Scope impact:** what is added, what is thrown away, and what must be rebuilt or re-tested.
- **Effort:** hours, from the department heads that own the hit tasks. Ask them in their tasks; do not invent numbers.
- **Cost:** the extra price for the client in the smallest currency unit (for VND, the amount × 100; for USD, cents), and the currency code.
- **Dates:** the current due date and the proposed one.
- **Risks:** what can go wrong, for example a dependency on a third party or a delay to another client.

## 3. File the change request

Create one approval of type `change_request`, linked to the project's root task and to the hit tasks:

```json
POST /api/companies/{companyId}/approvals
{
  "type": "change_request",
  "requestedByAgentId": "{your-agent-id}",
  "issueIds": ["{root-task-id}", "{hit-task-id}"],
  "payload": {
    "title": "Add Zalo login",
    "summary": "The client wants users to sign in with Zalo on the sign-in screen.",
    "changeKind": "add",
    "requestedBy": "Client project manager",
    "scopeImpact": "New OAuth provider, one new button and error state, re-test of sign-in.",
    "affectedIssueIds": ["{hit-task-id}"],
    "effortHours": 16,
    "costCents": 400000000,
    "currency": "VND",
    "currentDueDate": "2026-12-15",
    "proposedDueDate": "2026-12-22",
    "requirementsIssueId": "{root-task-id}",
    "requirementsDocumentKey": "requirements",
    "requirementsBaseRevisionId": "{latestRevisionId you read}",
    "risks": ["Zalo app review can take up to five working days."]
  }
}
```

`title`, `summary`, and `scopeImpact` are required. Dates use `YYYY-MM-DD`. The server refuses a payload that does not match.

Then tell the account lead which numbers to confirm with the client. The board approves only after the client agrees to the cost and the dates.

## 4. After the decision

Paperclip wakes you when the board decides.

**Approved:**

1. Read the `requirements` document again. If its `latestRevisionId` is not the `requirementsBaseRevisionId` you filed, merge the newer text first.
2. Save the new version with `PUT /api/issues/{requirementsIssueId}/documents/requirements` and `baseRevisionId`. Add a line at the top of its "Change log" section: the new version number, the date, the change title, and a link to the approval.
3. Ask the analysis lead to replan: update the hit tasks, create new ones, and move due dates. Ask the account lead to confirm the new plan with the client.

**Rejected or sent back:**

- Read the board's reason. For a revision, change what the reason names and resubmit the same approval. For a rejection, record the reason in the root task and ask the account lead to tell the client. The requirements stay as they are.

## Rules

- One change request per client change. Do not bundle unrelated changes into one approval.
- Never start, or let anyone start, changed work before the approval is approved.
- Never edit an old requirements revision. Each approved change is a new revision.
- Write for the board in the language it uses.
