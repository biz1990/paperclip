---
name: uat-acceptance
description: Run user acceptance testing (UAT) on a client build in a real browser with Playwright. Check it against the client's own description, attach screenshots as evidence, and return a pass or fail verdict with feedback a developer can act on.
key: paperclipai/optional/quality/uat-acceptance
recommendedForRoles:
  - qa
  - designer
tags:
  - uat
  - acceptance
  - playwright
  - browser
  - evidence
---

# UAT Acceptance

Try a build the way the client will use it, and decide whether it does what the client asked for. Automated tests prove the code is correct. UAT proves the product matches the client's description.

## When to use

- A task says a build is ready for UX or user acceptance.
- A developer says they fixed UAT feedback and asks for a re-test.
- The board asks whether a deliverable matches the client's request before final approval.

## When not to use

- The task asks for unit or contract tests. Use the developer's test suite.
- There is no running build to open. Ask the task owner for the URL or the start command, and stop.
- The only build is production and the task has no board approval to test there.

## Before you start

1. Read the client's original request, the analysis lead's acceptance criteria, and every change request that the board approved. The latest approved version of the requirements wins.
2. Write the list of checks before you open the browser. Each check is one line: **Given** a start state, **when** the user does something, **then** they see a result. Add one check for each main flow, each form, each error message, and each screen the client described.
3. Get the build URL. For a local build, start it with the command the task gives, and wait until the port answers.
4. Use only test accounts. Use credentials only from secrets that the board bound to this task, and read them from environment variables. Never type a real client password, never put a secret in a comment, a screenshot, or a file name, and never test on a client's live account without a board approval.

## Drive the browser

Use Playwright. If it is not installed in the workspace, install it for this run only:

```sh
npx --yes playwright@latest install chromium
```

Write a short script for each flow instead of one long script, so one failure does not hide the next. Example:

```js
// uat/checkout.spec.mjs: run with `npx --yes playwright@latest test uat/`
import { test, expect } from "@playwright/test";

test("a customer can place an order", async ({ page }) => {
  await page.goto(process.env.UAT_BASE_URL + "/products");
  await page.screenshot({ path: "uat-evidence/01-products.png", fullPage: true });
  await page.getByRole("button", { name: "Add to cart" }).first().click();
  await page.getByRole("link", { name: "Cart" }).click();
  await expect(page.getByText("1 item")).toBeVisible();
  await page.screenshot({ path: "uat-evidence/02-cart.png", fullPage: true });
});
```

Rules for every flow:

- Use the words and the order of steps that the client used. Find elements by role and visible text, not by CSS classes.
- Take a screenshot at each state the client described, and after each failure.
- Test a desktop viewport (1366 × 768) and a phone viewport (390 × 844) when the client will use phones.
- Try the mistakes a real user makes: an empty required field, a wrong format, a double click on submit, the back button.
- Read the browser console and the failed network requests. Record each error.
- Close the browser when you finish.

If Playwright cannot run in this workspace and the Browser Use Cloud connection is available to you, use it with the same checks. Otherwise say which checks you could not run and why.

## Attach the evidence

Attach every screenshot and the results file to the task as deliverables, as the `paperclip` skill describes. A path on your disk is not evidence, because the board cannot open it. Name files in order (`01-login.png`, `02-dashboard.png`) so the board reads them as a story.

## Report the verdict

Post one comment on the task in this format. Write it in the language the board uses.

```md
## UAT result: PASS | FAIL

Build: <URL or commit> · Requirements version: <version> · Viewports: <list>

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Given …, when …, then … | ✅ Pass | 01-products.png |
| 2 | Given …, when …, then … | ❌ Fail | 03-error.png |

### Does it match the client's description?
<Yes / No, and the differences in one or two sentences each.>

### Feedback for development
1. **<Short title>** (severity: blocker | major | minor)
   - Steps: …
   - Expected (from the client's description): …
   - Actual: …
   - Evidence: <file>, console: <error text>

### Not tested
<Checks you could not run, and why.>
```

- **PASS** only when every check passes and nothing the client asked for is missing.
- **FAIL** when any blocker or major item exists. Send the feedback to the task owner (for example the app development lead) so they can plan the fix.
- Do not fix the code yourself. Do not change the requirements. When the client's description is unclear or conflicts with the build, say so and ask the analysis lead.

## Re-test

When a fix comes back, re-run the failed checks and the checks next to them, and post a new verdict. Keep the old verdict in the thread. Do not edit it.
