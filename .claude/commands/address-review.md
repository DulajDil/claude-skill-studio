---
description: "Workflow: Work through the review comments on a pull request. It reads every open thread and proposes a change for each; once you approve, it makes them on the PR's branch, checks them, pushes and resolves the threads it fixed (no \"Done\" replies)."
argument-hint: <task, idea, ticket or bug report>
---
<!-- Generated from .claude/workflows/address-review.yaml by the workflow console. Edit the workflow (or save it in the console) instead of this file. -->

Run the **address-review** workflow on this task:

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

1. **collect** — subagent `review-responder` (permissions: read-only). Instructions: Read every open review thread on the pull request in the task and propose the change for each.
2. **approve-plan** — APPROVAL GATE. STOP and ask me: "Check the proposed change for each comment. Approve to make them; add or overrule items in Notes. Reject to have it rethink."
3. **fix** — subagent `implementer`. It must use the `/ponytail`, `/airbnb-javascript-style` skills for this step. Give it the output of: `collect`. Instructions: First check out the pull request's branch with `gh pr checkout <number>`. If the checkout has uncommitted changes that aren't part of this PR, stop and say so. Make exactly the approved changes (plus anything in the human's notes), with a test wherever a comment asks for different behaviour. Commit each fix with a Conventional Commits message that uses the PR's scope. Don't push. Finish with each thread id and the commit that addresses it.
4. **review** — subagent `reviewer`. It must use the `/airbnb-javascript-style` skill for this step. Give it the output of: `collect`, `fix`. On blocking findings, loop back to `fix` (max 2 times). Instructions: Check every thread marked Change is really addressed by the new commits, and that nothing else broke. Judge it the way that reviewer would.
5. **verify** — subagent `verifier`. Give it the output of: `collect`. On blocking findings, loop back to `fix` (max 2 times). Instructions: Run the repo's real checks on the PR branch as it is now.
6. **approve-publish** — APPROVAL GATE. STOP and ask me: "The fixes are committed on the PR's branch. Approve to push them and resolve the threads they address. To keep them local, click Stop."
7. **publish** — subagent `implementer`. Give it the output of: `collect`, `fix`. This step may push the run branch and open the PR — nothing else. Instructions: Push the PR's branch (git push origin <branch>). Then resolve, never reply to, each review thread the fixes addressed, with `gh api graphql -f query='mutation { resolveReviewThread(input:{threadId:"<id>"}) { thread { id isResolved } } }'`, one per thread id from collect. Leave threads you didn't address open. Finish with the PR URL on its own line and the list of threads resolved and left open.
