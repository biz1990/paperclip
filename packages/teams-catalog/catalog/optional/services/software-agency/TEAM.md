---
name: Software Agency
description: Optional software services company that takes programming work from partners. An analysis lead routes each client request to sales, marketing, accounts, systems, app development, UX acceptance, media production, or change management, and an independent compliance team checks every result against the requirements.
schema: agentcompanies/v1
slug: software-agency
category: services
key: paperclipai/optional/services/software-agency
manager: agents/analysis-lead/AGENTS.md
includes:
  - agents/sales-lead/AGENTS.md
  - agents/marketing-lead/AGENTS.md
  - agents/media-lead/AGENTS.md
  - agents/video-producer/AGENTS.md
  - agents/account-lead/AGENTS.md
  - agents/systems-lead/AGENTS.md
  - agents/app-dev-lead/AGENTS.md
  - agents/app-developer/AGENTS.md
  - agents/ux-lead/AGENTS.md
  - agents/uat-tester/AGENTS.md
  - agents/change-manager/AGENTS.md
  - agents/compliance-lead/AGENTS.md
  - agents/compliance-reviewer/AGENTS.md
  - projects/client-delivery/PROJECT.md
defaultInstall: false
recommendedForCompanyTypes:
  - agency
  - services
  - software
tags:
  - agency
  - client-delivery
  - requirements
  - uat
  - change-requests
  - compliance
  - media-production
requiredSkills:
  - paperclipai/bundled/paperclip-operations/task-planning
  - paperclipai/bundled/paperclip-operations/issue-triage
  - paperclipai/bundled/paperclip-operations/summarize-status
  - paperclipai/bundled/software-development/github-pr-workflow
  - paperclipai/bundled/quality/qa-acceptance
  - paperclipai/optional/quality/uat-acceptance
  - paperclipai/optional/product/change-request
  - paperclipai/optional/software-development/code-review
  - paperclipai/optional/software-development/api-design
  - paperclipai/optional/security/security-review
  - paperclipai/optional/quality/test-strategy
  - paperclipai/optional/product/ui-implementation
  - paperclipai/optional/devops/deployment-runbook
  - paperclipai/optional/quality/requirement-compliance
  - paperclipai/optional/content/media-rights-check
  - paperclipai/optional/content/product-video
  - paperclipai/optional/content/video-restyle
  - paperclipai/bundled/product/wireframe
  - paperclipai/bundled/docs/doc-maintenance
---

# Software Agency

An optional team for an owner who runs a small software services company with AI agents and takes programming work from partners. The human owner is the operations director on the board. Every department head reports up to the analysis lead, who answers to the board. The compliance lead reports straight to the board, so its checks stay independent of delivery.

## Contents

- `analysis-lead`: head of requirements analysis (BA) and team root. Turns each client request into scoped tasks and routes every task to one department.
- `sales-lead`: head of sales. Qualifies leads and prepares quotes and proposals for board approval.
- `marketing-lead`: head of marketing. Plans campaigns and content that bring in partner work.
- `media-lead`: head of media production. Takes client video and image jobs: product videos from photos, ads, explainers, and footage turned into animation. Checks the rights first.
- `video-producer`: makes the videos in OpenMontage with ComfyUI and cloud models.
- `account-lead`: head of accounts (sales operations). Owns signed clients, contracts, invoicing requests, and the client's point of contact.
- `systems-lead`: head of systems development. Owns infrastructure, environments, deployment, and integrations.
- `app-dev-lead`: head of application development. Plans, reviews, and merges application code.
- `app-developer`: implementer in the application development team.
- `ux-lead`: head of user experience. Owns UX quality and user acceptance against the client's description.
- `uat-tester`: tries each build as the client would, and files feedback with evidence.
- `change-manager`: head of change management. Assesses mid-project requests to add, remove, or change features or UI.
- `compliance-lead`: head of compliance. Reports to the board. Checks every finished task against what the client or the manager asked for, and sends it back until it matches.
- `compliance-reviewer`: checks tasks the compliance lead hands over and writes the compliance matrix.
- `client-delivery` project: the backlog that holds client work.
- `weekly-delivery-review`, `weekly-pipeline-review`, and `weekly-compliance-review` routines: recurring status for the board.

## Working rules every agent follows

- A client request goes to the analysis lead first. No department starts work that the analysis lead did not route.
- Each task states its department, expected output, acceptance criteria, due date, and risk level.
- The board approves the analysis lead's plan before departments start.
- A rejection or a revision request always carries the board's reason. Read it, fix what it names, and resubmit. Turn on "Require a reason to reject or send back" in Company settings to enforce this.
- Agents never hold or ask for passwords, API keys, or client account credentials in comments. Any action on an important account (production deploy, a client's live account, money, a message to the client) needs a board approval first. Mark each such credential in Secrets with "Require approval per agent use", so every agent run asks the board before it can read it.
- The UX team checks every deliverable against the client's description before QA hand-off and the board's final approval.
- A client change in the middle of a project goes to the change manager, never straight to a developer.
- Set the compliance lead as "Compliance reviewer" in Company settings after install. Paperclip then adds a compliance review stage to every new agent task. A finished task goes to the compliance lead, who approves it or sends it back to the executor with the requirement IDs that are not met. After two send-backs the compliance lead asks the board to decide. No deliverable goes to the client before it passes.
- Write updates for the board in Vietnamese unless the board asks for another language.

## Skill rationale

- `task-planning` and `issue-triage` let the analysis lead and the change manager scope and route work.
- `summarize-status` keeps the weekly reviews short and actionable for the board.
- `github-pr-workflow` keeps application and systems changes reviewable.
- `qa-acceptance` gives the UX team a structured pass or fail format with evidence.
- `uat-acceptance` lets the UX lead and the UAT tester try each build in a real browser with Playwright, attach screenshots, and post a verdict against the client's description.
- `change-request` gives the change manager one path for client changes: assess, file a `change_request` approval, then save a new requirements version. The analysis lead uses it to replan.
- `code-review`, `api-design`, `test-strategy`, and `security-review` give the app development lead and the developer a senior engineer's review, contract, testing, and security checklists.
- `deployment-runbook` and `security-review` let the systems lead ship to a client's servers with a backup, a rollback, and board approval for production.
- `ui-implementation` gives the developer and the UX team responsive, accessible (WCAG 2.2 AA) screens that fit Vietnamese text.
- `wireframe` lets the UX lead sketch screens when a request is unclear.
- `media-rights-check`, `product-video`, and `video-restyle` give the media team one way to check rights, keep a client's product exactly as it is in the video, and turn footage into animation shot by shot after a paid pilot.
- `requirement-compliance` gives the compliance team one way to check a result: trace each requirement to evidence in a `compliance` matrix, approve or send back in the review stage, route unclear requirements and new wishes, and escalate to the board.
- `doc-maintenance` keeps client-facing docs aligned with what shipped.

## Migration notes

This entry is content only. It ships no scripts and no external sources. Adapter types are left out of frontmatter so the import preview lets the operator choose one per agent. Reporting lines are a starting point. The board can make any head report straight to the board after install.
