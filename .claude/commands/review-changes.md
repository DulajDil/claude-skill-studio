---
description: "Workflow: Review code you wrote by hand — uncommitted changes plus the commits on your branch — for bugs, tests, readability and security, run the checks, and get one prioritised report. Read-only, so nothing in your checkout is changed."
argument-hint: <task, idea, ticket or bug report>
---
<!-- Generated from .claude/workflows/review-changes.yaml by the workflow console. Edit the workflow (or save it in the console) instead of this file. -->

Run the **review-changes** workflow on this task:

<task>
$ARGUMENTS
</task>

You are the orchestrator. Do not do the steps' work yourself: run each agent step by delegating to the named subagent with the Agent tool, and give it only what it needs — the task, the outputs listed for it, and any findings or feedback — under the headings `## Task`, `## Plan`, `## Output of step "<id>"`, `## Findings to fix`, `## Human feedback`, `## Focus`, `## Instructions`.

## Rules

- This workflow is **read-only**. Work in the current checkout; no subagent may edit files, commit, or push.
- **Approve steps:** STOP. Show me the relevant output, ask the question, and wait for my answer. If I reject with feedback, re-run the previous agent step with my feedback under `## Human feedback` (and its previous output), then come back to the same approve step.
- **Loops:** reviewing agents end with a fenced JSON verdict. If any verdict is `changes_requested` with at least one `blocking` finding, go back to the named step with the merged findings under `## Findings to fix`, then continue forward again. When the loop limit is reached, STOP and ask me whether to continue anyway or loop again.
- **Parallel steps:** launch all the agents in a single message (one Agent call per focus) and merge their findings.
- **Repo notes:** if `.claude/workflow-console.yaml` has `notes`, give them to every subagent under `## Repo notes`.
- `security-reviewer` has no shell: pass it the changed files (`git diff --name-only <base>...HEAD`) and the diff.
- Nothing is pushed or opened as a PR except by a publish step, and only after I have approved the step before it in this conversation.
- Keep a short running status: which step, which attempt, verdicts. Finish with a summary of every step's outcome and where the branch is.

## Steps

1. **scope** — subagent `reviewer` (permissions: read-only). Instructions: Don't review yet: collect the change set the other steps will review. 1. The task may name files, a commit range or a base branch; use them. Otherwise the change set is: uncommitted work (`git status --short`, `git diff`, `git diff --staged`), plus the commits on this branch that aren't on its base (`git log --oneline <base>..HEAD`, `git diff <base>...HEAD`). The base is the branch the task names, else origin's default branch (`git symbolic-ref refs/remotes/origin/HEAD`). 2. Read every untracked file in the change set in full. Output: one paragraph on what the change does, the list of changed files with their status, and the full diff (untracked files as added). No verdict needed. If there are no changes, say so plainly.
2. **review** — run 3 `reviewer` subagents in parallel with focuses: `correctness`, `tests`, `readability` (permissions: read-only). It must use the `/airbnb-javascript-style` skill for this step. Give it the output of: `scope`. Instructions: Review only the change set from the scope step (read surrounding code as needed). The author wrote it by hand; follow the repo's own conventions and CLAUDE.md. Give file:line, why it matters and a concrete fix for every finding. Don't edit anything.
3. **security** — subagent `security-reviewer` (permissions: read-only). Give it the output of: `scope`. Instructions: Review only the change set from the scope step. Give file:line, the risk and a concrete fix for every finding. Don't edit anything.
4. **verify** — subagent `verifier` (permissions: read-only). Give it the output of: `scope`. Instructions: Run the repo's real checks (lint, typecheck, tests, build — whichever exist) on the checkout as it is, uncommitted changes included. Report pass/fail with the failing output. Don't fix anything.
5. **report** — subagent `reviewer` (permissions: read-only). Give it the output of: `scope`, `review`, `security`, `verify`. Instructions: Merge everything above into one report for the author. Drop duplicates and anything outside the change set. ## Verdict — one line: ready to commit / fix first, and why. ## Must fix — bugs, failing checks, security problems. ## Should fix — tests and readability that a reviewer would raise. ## Nice to have — at most 5. ## Checks — each check run and its result. Each finding: `file:line` — the problem — the fix. Plain language, most important first.
