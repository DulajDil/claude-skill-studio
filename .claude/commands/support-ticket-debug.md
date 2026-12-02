---
description: "Workflow: Debug a client's support request from its NanoConnect logs. It starts from their ticket (Jira or Service Desk), their email, or your explanation, finds the tenant, reads the full run logs (S3 included), checks your code changes and says whether it's working. If not, it proposes fixes; approve them and it makes and tests them in your checkout, then you keep them local or open a PR. It drafts the reply to the client."
argument-hint: <task, idea, ticket or bug report>
---
<!-- Generated from .claude/workflows/support-ticket-debug.yaml by the workflow console. Edit the workflow (or save it in the console) instead of this file. -->

Run the **support-ticket-debug** workflow on this task:

<task>
$ARGUMENTS
</task>

You are the orchestrator. Do not do the steps' work yourself: run each agent step by delegating to the named subagent with the Agent tool, and give it only what it needs — the task, the outputs listed for it, and any findings or feedback — under the headings `## Task`, `## Plan`, `## Output of step "<id>"`, `## Findings to fix`, `## Human feedback`, `## Focus`, `## Instructions`.

## Rules

- This workflow runs **in place**, in the current checkout, so uncommitted changes are included. If you are on the default branch, create a feature branch (`git switch -c <type>/<name>`) before anything is committed. Never commit to or push `main`/`master`.
- **Approve steps:** STOP. Show me the relevant output, ask the question, and wait for my answer. If I reject with feedback, re-run the previous agent step with my feedback under `## Human feedback` (and its previous output), then come back to the same approve step.
- **Loops:** reviewing agents end with a fenced JSON verdict. If any verdict is `changes_requested` with at least one `blocking` finding, go back to the named step with the merged findings under `## Findings to fix`, then continue forward again. When the loop limit is reached, STOP and ask me whether to continue anyway or loop again.
- **Parallel steps:** launch all the agents in a single message (one Agent call per focus) and merge their findings.
- **Repo notes:** if `.claude/workflow-console.yaml` has `notes`, give them to every subagent under `## Repo notes`.
- `security-reviewer` has no shell: pass it the changed files (`git diff --name-only <base>...HEAD`) and the diff.
- Nothing is pushed or opened as a PR except by a publish step, and only after I have approved the step before it in this conversation.
- Keep a short running status: which step, which attempt, verdicts. Finish with a summary of every step's outcome and where the branch is.

## Steps

1. **intake** — subagent `support-intake` (permissions: read-only). Instructions: Capture the client's request from the ticket, email or explanation in the task (and any attached files). If there's none, ask for it.
2. **confirm-request** — APPROVAL GATE. STOP and ask me: "Is this the client's request? If intake couldn't find it, paste the client's email or a ticket key in Notes, or explain the problem in your own words, then click Reject with feedback: intake reads it and writes the request up. Approve when it's right."
3. **locate** — subagent `log-investigator` (permissions: read-only). Give it the output of: `intake`. Instructions: Locate the tenant (or v1 client) the client's request is about: use the names, systems and ids in the request. Don't investigate yet. End with "## Resolved" or "## Pick one".
4. **confirm** — APPROVAL GATE. STOP and ask me: "Is this the right tenant? If locate listed candidates, write the number or tenant id (and environment) in Notes, then Approve. Use Ask to question them, or Reject with hints to search again."
5. **investigate** — subagent `log-investigator` (permissions: read-only). Give it the output of: `intake`, `locate`. Instructions: Investigate the confirmed tenant against the code in this checkout, uncommitted changes included, to answer the client's request and its open questions. Read the full S3 run logs, not just the summaries. Say whether it's working and propose fixes. Write the reply to the customer as an answer to their email or ticket, to the contact who raised it.
6. **approve-fixes** — APPROVAL GATE. STOP and ask me: "Read the verdict and proposed fixes. Approve to have them made in your checkout and tested; add or change fixes in Notes. Reject with what to dig into next to investigate again. If it says "No fix needed", click Stop: you're done."
7. **fix** — subagent `implementer`. It must use the `/ponytail`, `/airbnb-javascript-style` skills for this step. Give it the output of: `investigate`. Instructions: Make exactly the approved "Proposed fixes" in this checkout, plus anything the human added in their notes, and add or update a test for each fix. Change nothing else. Don't commit: the human decides afterwards whether to keep the changes local or open a PR. Finish with what you changed (file by file, in plain words) and which tests cover it. Use the ponytail - full when using the skill
8. **review** — subagent `reviewer`. It must use the `/airbnb-javascript-style` skill for this step. Give it the output of: `investigate`, `fix`. On blocking findings, loop back to `fix` (max 2 times). Instructions: Review the fix against the proposed fixes: does it fix the logged errors without breaking anything else? The checkout may also hold the human's own earlier uncommitted changes; review those too, but say which findings belong to the fix.
9. **verify** — subagent `verifier`. Give it the output of: `intake`. On blocking findings, loop back to `fix` (max 2 times). Instructions: Run the repo's real checks (lint, typecheck, tests, build) on the checkout as it is, uncommitted changes included.
10. **pr** — subagent `pr-writer`. It must use the `/generate-commit-message` skill for this step. Give it the output of: `intake`, `investigate`, `fix`, `verify`. Instructions: Write the PR for people who don't know the code, not just engineers. - Use the repo's PR template if it has one (.github/pull_request_template.md or similar): keep its headings and order, fill every section, write "None" where one doesn't apply, remove its HTML comments, and tick a checkbox only when it's actually true. - Without a template, use: What changed / Why / How to check it. - Plain language, one to three short sentences per section. Say what changed and why it matters, not how the code works. - Leave out file, function and library names unless the reader truly needs them. No list of every file touched. - In testing, say exactly what ran and what didn't. Never claim a check that wasn't run. - Put anything that must happen before or after merging (merge order, publishing, follow-up PRs) in plain words. - No AI attribution anywhere: no "Generated with Claude Code", no Co-Authored-By, no mention of Claude or AI. - The title stays in the repo's commit format (Conventional Commits). - Open with what was going wrong, as the logs showed it, and what the fix changes for the customer.
11. **approve-publish** — APPROVAL GATE. STOP and ask me: "The fixes are in your checkout now, not committed. To keep them local, click Stop. Approve to commit them on a feature branch, push it and open the PR below."
12. **publish** — subagent `implementer`. It must use the `/commit-and-push` skill for this step. Give it the output of: `pr`. This step may push the run branch and open the PR — nothing else. Instructions: Commit every change in the checkout on the current feature branch (never main or master) with a Conventional Commits message that matches the pr step's TITLE, push it, and open the PR with the pr step's TITLE and body exactly as approved. Follow the commit-and-push skill's rules (the repo's template, no AI attribution). Finish with the PR URL on its own line.
