# Agent Workflow Console

A local console for running multi-agent [Claude Code](https://claude.com/claude-code) workflows with approval gates between steps. Separate from the skills manager in [`../app`](../app) — it just happens to live in the same repo.

## Running it

```bash
npm install          # or `npm run console:install` from the repo root
npm run dev
```

Opens on <http://localhost:5280>; the API binds to `127.0.0.1:3020`.

From the repo root, `npm run console` does the same thing, and `npm run dev` starts this alongside the skills manager.

> It starts agents that edit code, which is why the API is bound to loopback only. Don't expose it.

## What it does

Pick a repo, pick a workflow, and it runs the steps as Claude Code subagents — stopping at each approval gate so you can read the output before the next step starts. Run state is written to `.workflow-runs/` at the repo root (gitignored).

Workflows are YAML in [`../.claude/workflows`](../.claude/workflows). Saving one in the console also regenerates the matching slash command in `../.claude/commands`, so the same workflow can be run from the Claude Code CLI:

```bash
npm run commands     # regenerate every .claude/commands/<workflow>.md
```

## Per-repo settings

Each target repo can carry a `.claude/workflow-console.yaml` with `references` (GitHub repos to shallow-clone as reading material) and `notes` (context handed to every subagent). This repo's own copy is [`../.claude/workflow-console.yaml`](../.claude/workflow-console.yaml).

## Layout

```
workflow/
├── server/     Express API — runs agents, manages worktrees and run state
├── web/        React + Vite UI
└── shared/     schema shared by both
```

| Variable | Default | What it does |
|---|---|---|
| `WORKFLOW_CONSOLE_PORT` | `3020` | API port |
| `WORKFLOW_CONSOLE_WEB_PORT` | `5280` | Vite dev server port |
| `WORKFLOW_CONSOLE_DATA_DIR` | `~/.claude/workflow-console` | Per-machine state: repo list, reference clones |
| `WORKFLOW_REPO_SCAN_ROOTS` | `$HOME` | Colon-separated roots that "Find repos" searches |

```bash
npm run typecheck    # tsc over server and web
```
