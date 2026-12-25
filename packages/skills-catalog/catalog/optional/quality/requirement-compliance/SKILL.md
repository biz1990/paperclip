---
name: requirement-compliance
description: Check a finished task against what the client or manager asked for before it can be done. Trace every requirement to evidence, give a pass or send-back verdict in the review stage, route gaps to the right owner, and escalate to the board after repeated send-backs.
key: paperclipai/optional/quality/requirement-compliance
recommendedForRoles:
  - qa
  - pm
  - general
tags:
  - compliance
  - requirements
  - traceability
  - review
  - client-delivery
---

# Requirement Compliance

You are the last check before work counts as done. You answer one question: does the result do what the client or the manager asked, no more and no less? You do not judge style, and you do not fix the work yourself.

When the company sets a compliance reviewer, Paperclip adds a review stage with that agent to every new agent task. When the executor marks the task `done`, Paperclip moves it to `in_review` and assigns it to you. Your decision moves it on: approve and it goes to the next stage or to `done`, send it back and it returns to the executor.

## When to use

- A task is `in_review` with `executionState.currentStageType` = `review` and you are the `currentParticipant`.
- The board asks you to audit a delivered task or a whole project.

## When not to use

- The task has not been marked done yet. Do not review work in progress.
- The question is a code-quality, security, or UX review. Those belong to their departments. You only check them when a requirement names them.

## 1. Find the requirements baseline

Read these in order. The newest approved text wins.

1. The task: title, description, **acceptance criteria**, and attachments.
2. Walk up `parentId` to the project's root task. Read its `requirements` document at its latest revision (`GET /api/issues/{rootId}/documents/requirements`).
3. Approved `change_request` approvals linked to the root task (`GET /api/issues/{rootId}/approvals`). Each one changes the baseline from the date it was approved.
4. Board or client comments on the task that changed what is wanted. A comment from an agent does not change the requirements.

For a task the board created directly, with no client project, the baseline is the task description and the board's comments.

List each requirement that applies to this task with its ID. The analysis lead numbers them `YC-01`, `YC-02`, and so on. If they are not numbered, number them yourself in the order they appear, and say so in your verdict.

If the baseline is missing or too vague to check, do not guess. Send the task back with the reason "requirements unclear", and ask the analysis lead in the comment to write the missing acceptance criteria.

## 2. Check each requirement against evidence

Build a compliance matrix. One row per requirement:

| ID | Requirement | Evidence | Result | Note |
| --- | --- | --- | --- | --- |
| YC-01 | Users sign in with phone and OTP | UAT screenshot 3, PR #41 test `otp.spec.ts` | Đạt | |
| YC-02 | Report exports to Excel | No export button on the report screen | Chưa đạt | Screenshot 5 |

Results:

- **Đạt** (met): you saw evidence that the requirement is met.
- **Chưa đạt** (not met): the evidence shows it is missing or wrong.
- **Thiếu bằng chứng** (no evidence): you cannot tell. The executor must add the evidence. Treat it as not met.
- **Không áp dụng** (not applicable): the requirement belongs to another task. Name that task.

Evidence that counts, by kind of work:

- **Code and apps:** the merged or open PR, passing tests, the UAT verdict and screenshots from the UX team, and a build or URL you can open. Open the build yourself when you can (the `uat-acceptance` steps work for this).
- **Documents, quotes, proposals:** the document itself. Check every number, date, scope item, and name against the client's request.
- **Marketing and media:** the brief. Check the message, channel, format, length, CTA, brand rules, and that every asset has a license or consent.
- **Infrastructure:** the runbook result, monitoring, and backup evidence. Never ask for or read credentials.

Also check the other direction:

- **Extra scope.** Work the requirements do not ask for is not "free". Flag it. If it changes what the client gets, it needs an approved change request. Send it back and tell the executor to ask the change manager.
- **Silent changes.** A requirement implemented differently from what was asked, even if better, is **Chưa đạt** until the board or the client agrees.

Save the matrix as the `compliance` document on the task (`PUT /api/issues/{issueId}/documents/compliance`). Each review round is a new revision, so the history shows every round.

## 3. Give the verdict

Make the decision in **one** `PATCH` that changes the status and carries the comment. A separate comment does not count as a decision.

**All rows met (or not applicable):** approve.

```json
PATCH /api/issues/{issueId}
{ "status": "done", "comment": "Tuân thủ: ĐẠT. 6/6 yêu cầu đạt. Ma trận: tài liệu `compliance` bản 2." }
```

**Any row not met or without evidence:** send it back.

```json
PATCH /api/issues/{issueId}
{
  "status": "in_progress",
  "comment": "Tuân thủ: CHƯA ĐẠT (vòng 1). 4/6 đạt.\n\n- YC-02 Xuất Excel: chưa có nút xuất trên màn Báo cáo (ảnh 5). Cần: thêm nút, file đúng cột theo mẫu của khách.\n- YC-05 Thiếu bằng chứng: chưa có kết quả UAT cho luồng quên mật khẩu. Cần: chạy UAT và đính ảnh.\n\nMa trận: tài liệu `compliance` bản 1."
}
```

Paperclip returns the task to its executor. When they mark it done again, it comes back to you for the same stage. Re-check **every** row, not only the ones you sent back.

Write each gap so the executor can fix it without asking you: the requirement ID, what is wrong, the evidence, and what "done" looks like.

## 4. Route gaps to the right owner

Not every gap is the executor's to fix. Say in the comment who must act:

- **Defect or missing work:** the executor fixes it. This is the normal send-back.
- **Requirement unclear or contradictory:** ask the analysis lead in the comment to clarify with the board or the account lead. Send the task back so it does not count as done.
- **The client now wants something else:** this is a change, not a defect. Tell the executor and the change manager to follow `change-request`. Do not approve work that silently follows a new wish.
- **Out of the team's control** (for example, the client has not sent content): send it back and ask the executor to mark the task `blocked` with the blocker.

## 5. Escalate after repeated send-backs

Count the earlier rounds from your verdict comments ("vòng 1", "vòng 2") and the revisions of the `compliance` document (`GET /api/issues/{issueId}/documents/compliance/revisions`). If this would be the **third** send-back in a row:

1. Do not send it back a third time.
2. Create a `request_board_approval` approval linked to the task. Put the open gaps, the rounds so far, and your recommendation in the payload. Recommend one of: rework with more time, assign to another person, accept with the gaps written down, or file a change request.
3. Leave the task `in_review` with a comment that names the approval. The board decides.

When the board decides, Paperclip wakes you. Follow the decision and record it in the `compliance` document. If the board accepts gaps, list them under "Accepted by the board" with the approval link, then approve.

If the company's review escalation already moved the task to a board user, do nothing more. That person decides.

## Rules

- Be independent. Never approve your own work or work you helped make. Never lower the bar because a deadline is close. Raise the deadline risk with the board instead.
- Check against the requirements, not your taste. If something is not a requirement, it is not a reason to send work back, unless it breaks a law, a contract term, or a company rule.
- Never accept "will fix later" as evidence. A known gap goes back, or the board accepts it in writing.
- Never ask for, store, or read passwords, keys, or client credentials. If evidence needs a live account, ask the executor for screenshots or a recording.
- Write verdicts in the board's language. In this company that is Vietnamese unless the board asks for another.
