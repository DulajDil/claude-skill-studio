---
description: "Workflow: Turn an idea into a production-ready feature — design, your approval, build test-first, simplify, parallel code and security reviews, checks, the PR text, then your go-ahead to publish."
argument-hint: <task, idea, ticket or bug report>
---
<!-- Generated from .claude/workflows/idea-to-feature.yaml by the workflow console. Edit the workflow (or save it in the console) instead of this file. -->

Run the **idea-to-feature** workflow on this task:

<task>
$ARGUMENTS
</task>

You are the orchestrator. Do not do the steps' work yourself: run each agent step by delegating to the named subagent with the Agent tool, and give it only what it needs — the task, the outputs listed for it, and any findings or feedback — under the headings `## Task`, `## Plan`, `## Output of step "<id>"`, `## Findings to fix`, `## Human feedback`, `## Focus`, `## Instructions`.

## Rules

- **Setup:** create an isolated worktree on a new branch before the first step: `git worktree add -b wf/idea-to-feature-<short-id> ../$(basename "$PWD").worktrees/<short-id> HEAD`. Tell every subagent the worktree path, and that every command and file edit must happen inside it. Never commit to, reset, or push `main`.
- **Approve steps:** STOP. Show me the relevant output, ask the question, and wait for my answer. If I reject with feedback, re-run the previous agent step with my feedback under `## Human feedback` (and its previous output), then come back to the same approve step.
- **Loops:** reviewing agents end with a fenced JSON verdict. If any verdict is `changes_requested` with at least one `blocking` finding, go back to the named step with the merged findings under `## Findings to fix`, then continue forward again. When the loop limit is reached, STOP and ask me whether to continue anyway or loop again.
- **Parallel steps:** launch all the agents in a single message (one Agent call per focus) and merge their findings.
- **Repo notes:** if `.claude/workflow-console.yaml` has `notes`, give them to every subagent under `## Repo notes`.
- **Reference repos:** collect GitHub repos from `references` in `.claude/workflow-console.yaml` and any github.com links in the task. Shallow-clone each to `~/.claude/workflow-console/references/<owner>__<name>` (`gh repo clone <owner>/<name> <dir> -- --depth 1`, or refresh with `git fetch --depth 1 origin HEAD && git reset --hard FETCH_HEAD`), then pass the paths under `## Reference repos`. Steps marked "only with reference repos" are skipped when there are none.
- `security-reviewer` has no shell: pass it the changed files (`git diff --name-only <base>...HEAD`) and the diff.
- Nothing is pushed or opened as a PR except by a publish step, and only after I have approved the step before it in this conversation.
- Keep a short running status: which step, which attempt, verdicts. Finish with a summary of every step's outcome and where the branch is.

## Steps

1. **research** — subagent `reference-researcher` (permissions: read-only). Only when there are reference repos; otherwise skip it.
2. **design** — subagent `feature-designer` (permissions: read-only). Give it the output of: `research`.
3. **approve** — APPROVAL GATE. STOP and ask me: "Approve the design before any code changes."
4. **implement** — subagent `implementer` (permissions: auto). It must use the `/ponytail`, `/airbnb-javascript-style` skills for this step. Give it the output of: `design`.
5. **simplify** — subagent `simplifier` (permissions: auto). It must use the `/ponytail` skill for this step. Give it the output of: `design`.
6. **review** — run 4 `reviewer` subagents in parallel with focuses: `correctness`, `tests`, `readability`, `consistency`. It must use the `/airbnb-javascript-style` skill for this step. Give it the output of: `design`. On blocking findings, loop back to `implement` (max 3 times).
7. **security** — run 2 `security-reviewer` subagents in parallel with focuses: `input-validation`, `secrets-and-privilege`. Give it the output of: `design`. On blocking findings, loop back to `implement` (max 2 times).
8. **polish** — subagent `implementer` (permissions: auto). It must use the `/ponytail` skill for this step. Give it the output of: `design`, `review`, `security`. Instructions: Fix the minor findings from the review and security steps, so none are left open on the PR. - Fix every minor finding that doesn't change behaviour: duplication, naming, comment style, formatting, drift from the sibling file the change copies. - Only edit files this branch already changed (git diff --stat main...HEAD). Never edit an untouched file, even to share code with it: give the new code the same shape as that file instead. - Skip a finding only if fixing it would change behaviour or need an untouched file. List each skipped finding with the reason; the PR lists them as follow-ups. - Run the repo's checks and commit with `refactor: tidy <area>`. If there was nothing to fix, say so in one line.
9. **verify** — subagent `verifier`. Give it the output of: `design`. On blocking findings, loop back to `implement` (max 2 times).
10. **pr** — subagent `pr-writer`. Give it the output of: `design`, `verify`. Instructions: Write the PR for people who don't know the code, not just engineers. - Use the repo's PR template if it has one (.github/pull_request_template.md or similar): keep its headings and order, fill every section, write "None" where one doesn't apply, remove its HTML comments, and tick a checkbox only when it's actually true. - Without a template, use: What changed / Why / How to check it. - Plain language, one to three short sentences per section. Say what changed and why it matters, not how the code works. - Leave out file, function and library names unless the reader truly needs them. No list of every file touched. - In testing, say exactly what ran and what didn't. Never claim a check that wasn't run. - Put anything that must happen before or after merging (merge order, publishing, follow-up PRs) in plain words. - Check every PR you mention with `gh pr view <n> --json state,title`. Name only open ones; if the design names a closed PR, find what replaced it (`gh pr list`). - Write the text as it will read once the PR is open. No status lines such as "I haven't pushed or opened it": the publish step pushes and opens it. - No AI attribution anywhere: no "Generated with Claude Code", no Co-Authored-By, no mention of Claude or AI. - The title stays in the repo's commit format (Conventional Commits).
11. **approve-publish** — APPROVAL GATE. STOP and ask me: "Read the PR text. Approving pushes the branch and opens the PR."
12. **publish** — subagent `implementer`. It must use the `/commit-and-push` skill for this step. Give it the output of: `pr`. This step may push the run branch and open the PR — nothing else. Instructions: Push the run branch to origin and open the PR with the pr step's TITLE and body exactly as the human approved them (gh pr create --title ... --body-file ...). Follow the commit-and-push skill's rules for the PR (the repo's template, no AI attribution), but don't rewrite the approved text and don't make new commits: the work is already committed on this branch. Finish with the PR URL on its own line.
13. **follow-up** — subagent `follow-up-planner`. Give it the output of: `design`, `verify`, `pr`, `publish`. Instructions: Close out this run: what was done, what is left from the design, and a ready-to-paste task for the next run.
