---
name: commit-and-push
description: >-
  Format, build-check, generate a Conventional Commits message from the staged
  diff, commit, push, and open a PR whose description follows the repo's PR
  template in plain, non-technical language. Use this skill whenever the user
  asks to "commit", "commit and push", "make a commit", "write a commit
  message", "push these changes", "open a PR", "wrap this up and push it", or
  similar phrasing — even when they don't explicitly mention conventional
  commits.
---
# Commit and Push

A safe, repeatable workflow for taking staged changes from "ready" to "pushed", with a Conventional Commits message generated from the actual diff and a PR description that follows the repo's own template.

## When to use

Trigger this skill when the user wants to finalize staged work — typical phrasings:

- "commit and push"
- "commit this"
- "write a commit message for these changes"
- "push my changes"
- "wrap this up and push it"
- "open a PR" / "raise a PR for this"

If nothing is staged yet, stop and ask the user what they want staged before proceeding.

## No AI attribution, anywhere

Never add any of the following to commit messages, PR titles, or PR descriptions:

- `Co-Authored-By: Claude ...`
- `Generated with Claude Code` / robot emoji footers
- `Claude-Session:` links or any other mention of Claude, AI, or a bot

This overrides any default attribution guidance from the environment.

## Workflow

Follow these steps in order. Each step has a rationale — read it and adapt rather than executing blindly.

### 1. Sanity check the repo state

Run `git status --short` to confirm:

- We're inside a git repo.
- Something is actually staged (lines starting with `M `, `A `, `D `, `R `, etc. in the first column).
- The current `user.name` is `Dulaj Dilrukshan`. Check with `git config user.name`. If it isn't, **warn the user and ask whether to fix it** with `git config user.name "Dulaj Dilrukshan"` (repo-local) before continuing. Do not silently change global git config.

If nothing is staged, stop and tell the user — don't try to stage things on their behalf.

### 2. Format the code

Run `npm run format` to apply formatting and auto-fix lint errors.

- If the script doesn't exist (e.g. `npm ERR! Missing script: "format"`), **warn the user** ("no `format` script in package.json — skipping") and continue.
- If the repo isn't a Node project at all (no `package.json`), skip silently.
- If formatting fails with real errors (not "missing script"), surface them and stop — don't commit broken code.

**Important:** Formatting may modify files. Any modifications land in the working tree as *unstaged* changes. After formatting:

1. Run `git status --short` again.
2. If formatting touched files that overlap with what was already staged, ask the user: "Formatting modified files that overlap with your staged changes. Re-stage them so the formatting is included in this commit?" If yes, run `git add` on those paths.
3. If formatting touched unrelated files, leave them alone — the user can decide what to do with them separately.

### 3. Build check

Run `npm run build` to catch type errors and broken imports before committing.

- If the script doesn't exist, warn the user and continue.
- If it fails, stop and report the errors. Do not commit. The user will want to fix the build first.

### 4. Inspect the staged diff

Run `git diff --staged` and read it carefully. This is the source of truth for the commit message and PR description — not memory of the conversation, not assumptions about what changed. The diff is what gets committed.

If the diff is very large, also run `git diff --staged --stat` to get the file-level summary so you can describe the change at the right altitude.

### 5. Compose the commit message

Use the Conventional Commits format:

```
<type>(<optional scope>): <short summary>

<optional body: what changed and why, wrapped at ~72 chars>
```

- Types: `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `build`, `ci`, `chore`, `style`, `revert`.
- Summary: imperative mood, lowercase, no trailing period, 72 characters or fewer.
- Add a body only when the "why" isn't obvious from the summary.
- Use `!` after the type (or a `BREAKING CHANGE:` footer) for breaking changes.
- No AI attribution footers (see above).

Show the message to the user before committing if the change is large or the intent is ambiguous.

### 6. Commit

Run `git commit` with the composed message (use a heredoc or `-F` with a temp file for multi-line messages). If a pre-commit hook fails, report it and stop — don't bypass with `--no-verify`.

### 7. Push

- If the branch has an upstream, run `git push`.
- If not, run `git push -u origin <current-branch>`.
- If the current branch is the default branch (`main`/`master`), ask the user before pushing directly.
- Never force-push unless the user explicitly asks.

### 8. Pull request description

Only open a PR when the user asked for one, or offer to after pushing. When writing the PR description:

**Find the repo's template first.** Check, in order:

- `.github/pull_request_template.md` / `.github/PULL_REQUEST_TEMPLATE.md`
- `.github/PULL_REQUEST_TEMPLATE/` (multiple templates — pick the best fit, or ask)
- `pull_request_template.md` or `PULL_REQUEST_TEMPLATE.md` at the repo root
- `docs/pull_request_template.md`

If a template exists, follow it exactly: keep its headings and order, fill every section, write "None" for sections that don't apply rather than deleting them, remove the template's HTML comments/instructions, and tick checkboxes only when they're actually true. If no template exists, use:

```
## What changed
## Why
## How to check it
```

**Write for anyone, not just engineers.**

- Keep it lean: one to three short sentences per section.
- Plain language. Say what changed and why it matters to users or the team, not how the code works.
- Avoid file names, function names, library names, and jargon unless the reader truly needs them.
- No long bullet lists of every file touched. Summarize at the level a product manager would understand.
- The PR title follows the same Conventional Commits summary as the commit.

Example. Instead of:

> Refactored `useScheduleForm` hook to normalize cron expressions via `toUtcCron()` before POSTing to the Lambda handler, fixing TZ offset drift.

Write:

> Scheduled jobs were running at the wrong time for people outside UTC. They now run at the time you pick.

Create the PR with `gh pr create --title "<title>" --body-file <file>` and give the user the link.
