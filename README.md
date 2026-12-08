# Claude Skills Manager

A small local web app for managing [Claude Code](https://claude.com/claude-code) skills — browse them, write new ones, install them — plus **Hitman's Skill Set**: the 18 skills I actually use, ready to install in one click.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![Node](https://img.shields.io/badge/Node-20%2B-5FA04E.svg)](https://nodejs.org)

![Claude Skills Manager: the skills library](docs/screenshots/skills.png)

Three folders, three things you might have come for:

| Folder | What's in it | How to use it |
|---|---|---|
| [`skills/`](skills/) | 18 skills, plain Markdown — nothing to run | Copy the folders, or install them from the app |
| [`app/`](app/) | The skills manager UI (React + Express) | `npm run dev` → <http://localhost:3002> |
| [`workflow/`](workflow/) | The agent workflow console | `npm run console` → <http://localhost:5280> |

---

## Just want the skills?

```bash
git clone https://github.com/DulajDil/claude-skills-manager.git
cd claude-skills-manager

# copy every skill into your Claude Code library
for d in skills/*/; do
  [ -f "$d/SKILL.md" ] && cp -R "$d" ~/.claude/skills/
done
```

Restart Claude Code and you're done. Use them as slash commands (`/commit`, `/debug`, `/explain`) or just describe what you want — Claude picks the right one on its own.

> One skill, `ui-ux-pro-max`, isn't in the folders above. It lives in [its author's repo](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) and is downloaded when you install it from the app.

## Prefer buttons?

```bash
npm run install:all
npm run dev
```

Open <http://localhost:3002> → **Starter Set** → **Install all** → restart Claude Code.

---

## The skills

### Git and pull requests

| Skill | What it's about |
|---|---|
| `commit` | Reads your staged diff and writes a Conventional Commits message from what actually changed. The quick everyday one. |
| `commit-and-push` | The full finish-the-job run: format, build-check, commit, push. Stops and asks rather than committing over a failing build. |
| `generate-commit-message` | The strict one. Output passes `@commitlint/config-conventional` every time, with attribution footers. Use it in repos that enforce commitlint. |
| `pr-description` | Turns your branch's commits into a PR title, a short summary, and a test plan a reviewer can follow. Paste-ready Markdown. |

### Reviewing and fixing code

| Skill | What it's about |
|---|---|
| `code-reviewer` | Reviews a diff for correctness, security, and maintainability, sorted by severity. Drops any finding it can't describe a real failure for, so you get fewer but realer problems. |
| `thermo-nuclear-code-quality-review` | A deliberately brutal maintainability audit — leaky abstractions, 2,000-line files, conditionals that have grown into spaghetti. Ask for it by name; it won't fire on its own. |
| `code-simplifier` | Tidies code you just changed for clarity while keeping behaviour identical. Follows your project's conventions over its own taste. |
| `debug` | Works a bug in order: reproduce, find the true origin, rank hypotheses, verify by reading code. No guessing, no shotgun fixes. |
| `test` | Writes unit tests in whatever framework the project already uses. Happy path, boundaries, error paths; mocks only real I/O. |
| `explain` | Explains code in four passes — what it does, how it works, why it's built that way, and where the traps are. Written for someone new to the codebase. |

### Writing code and docs

| Skill | What it's about |
|---|---|
| `airbnb-javascript-style` | Applies the Airbnb JS/TS guide: `const` over `let`, arrow functions, destructuring, naming, JSDoc comment rules. Kicks in whenever you touch JS or TS. |
| `ponytail` | Lazy senior dev mode. The smallest change that fully solves the task, explained in a reply a busy human reads once. Good antidote to over-engineering. |
| `readme-generator` | Builds or audits a README against a 15-section structure, with Mermaid diagrams for architecture and flows. Yes, it wrote this one. |
| `humanizer` | Rewrites AI-sounding prose so it reads like a person — kills the "not X but Y" tic, the forced triads, the stock words — without changing the meaning. |

### Design and prompts

| Skill | What it's about |
|---|---|
| `frontend-design` | Aesthetic direction for new UI: typography, visual hierarchy, and choices that don't look like a bootstrapped template. |
| `ui-ux-pro-max` <sup>↗</sup> | A big searchable database of UI styles, colour palettes, font pairings, icons, and motion presets. Downloaded from its author's repo on install, so it's always current. |
| `prompt-optimizer` | Takes a rough prompt, works out what you actually meant, and hands back a sharper one. Advisory only — it never runs the task itself. |
| `find-skills` | Searches the open skills ecosystem when you want something this set doesn't cover, and installs what it finds. |

<sup>↗</sup> Needs a network connection at install time. The other 17 work offline.

📖 Longer write-ups, trigger phrases, and how to add your own: **[`skills/README.md`](skills/README.md)**

---

## What the app does

| | |
|---|---|
| **My Skills** | Create, edit, and delete your skills in a browser instead of hand-editing YAML frontmatter |
| **Starter Set** | One-click install of everything in `skills/` |
| **Agents** | Build agents out of your skills and export them as `CLAUDE.md` |
| **Usage** | Token and cost breakdown read from your local Claude Code logs |
| **Marketplace** | Search [skillsmp.com](https://skillsmp.com) and install from it directly |

It's a local tool: runs on your machine, writes to your skills folder, no accounts, no cloud.

| Starter Set | Skill editor |
|---|---|
| ![Starter Set page: install the bundled skills in one click](docs/screenshots/starter-set.png) | ![Skill editor: name, trigger description and Markdown content](docs/screenshots/skill-editor.png) |

![Agents page: agents built from skills](docs/screenshots/agents.png)

**Built with** React 18 + Vite + TypeScript + Tailwind + shadcn/ui on the front, Express 4 on the back. Docker and Railway configs included.

---

## Running it

Needs Node.js 20+.

```bash
npm run install:all   # root, server, and client deps
npm run dev           # skills manager (UI + API) on :3002, console on :5280
```

| | |
|---|---|
| `npm run console` | Start just the workflow console on `:5280` |
| `npm run build` | Type-check and build client + server |
| `npm start` | Serve the built app and API together on `:3002` |
| `npm run usage` | Token/cost report in the terminal |

`npm run dev` starts both: the skills manager (UI and API on one port, with hot reload) and the workflow console. Each folder is its own npm package, so you can also work in one on its own — `npm --prefix workflow run dev`.

---

## Configuration

Optional — the defaults work.

```bash
cp .env.example app/server/.env
```

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3002` | Port for the API |
| `SKILLS_DIR` | `~/.claude-shared/skills` | Where skills are read and written. Set it to `~/.claude/skills` to skip symlinks |
| `AGENTS_DIR` | `~/.claude/agents` | Where agents are stored |
| `SKILLSMP_API_KEY` | *(none)* | Raises the marketplace limit from 50 to 500 searches/day. [Free key](https://skillsmp.com) |

`dotenv` doesn't expand `$HOME`, so write absolute paths.

---

## How a skill works

A skill is just a folder with a `SKILL.md` in it:

```
~/.claude/skills/
└── commit/
    └── SKILL.md
```

```markdown
---
name: my-skill
description: Use this skill when the user asks to ... (spell out the triggers)
version: 1.0.0
---

# My Skill

## Instructions
...
```

**The `description` is the part that matters.** It's the only thing Claude reads when deciding whether a skill is relevant, so write it as trigger conditions, not as a summary.

Claude looks in `~/.claude/skills` (every project) and `.claude/skills` (one project). If your `SKILLS_DIR` is elsewhere, symlink it in — or just point `SKILLS_DIR` at `~/.claude/skills`. **Restart Claude Code after installing** so it rescans.

---

## Security

> [!IMPORTANT]
> **Keep this on localhost.** The server creates and deletes files in your skills folder by design, and it has **no authentication**. Anyone who can reach the port can do the same.

Localhost or a LAN you trust. Don't put it behind a public tunnel or URL without adding auth first.

Skill and agent ids are validated as strict slugs and checked for directory containment in [`app/server/src/lib/safePath.ts`](app/server/src/lib/safePath.ts), so a request can't escape the skills folder. That limits the damage — it isn't access control.

Reaching it from your phone on the same Wi-Fi: `ipconfig getifaddr en0`, then open `http://<that-ip>:3002`.

---

## Reference

<details>
<summary><strong>Project structure</strong></summary>

```
claude-skills-manager/
├── skills/                     # Hitman's Skill Set — just Markdown
│   ├── README.md               # what each skill does + how to add your own
│   ├── manifest.json           # which skills show up on the Starter Set page
│   └── <skill-name>/SKILL.md
├── app/                        # the skills manager
│   ├── server/                 # Express API (TypeScript)
│   │   └── src/
│   │       ├── lib/safePath.ts # slug validation + directory containment
│   │       ├── routes/         # skills, bundled, agents, usage, marketplace
│   │       └── index.ts
│   ├── client/                 # React + Vite + shadcn/ui
│   │   └── src/
│   │       ├── pages/          # Skills, Starter, Marketplace, Usage, Agents
│   │       ├── components/
│   │       └── lib/
│   └── scripts/usage.mjs       # CLI token/cost reporting
├── workflow/                   # agent workflow console (its own package)
│   ├── README.md
│   ├── server/ web/ shared/
│   └── package.json
├── .claude/                    # workflows, commands and agents the console runs
├── Dockerfile
└── .env.example
```

</details>

<details>
<summary><strong>API</strong></summary>

**Your skills**

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/skills` | List all |
| `GET` | `/api/skills/:id` | Get one |
| `POST` | `/api/skills` | Create |
| `PUT` | `/api/skills/:id` | Update |
| `DELETE` | `/api/skills/:id` | Delete |

Ids must match `^[a-z0-9][a-z0-9-]*$`; anything else returns `400`.

**Starter set**

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/bundled` | List the set and whether each skill is installed |
| `POST` | `/api/bundled/install` | Install one (`{ id }`) or all (`{ all: true }`); `{ overwrite: true }` replaces |

Install returns `{ installed, skipped }` — check `skipped` for skills that already existed or whose download failed. Skills declared with a `source` in `manifest.json` are fetched from GitHub at install time. Only repos named in that manifest are ever fetched; the browser sends an id, never a URL.

**Marketplace**

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/marketplace/search?q=...` | Search skillsmp.com |
| `POST` | `/api/marketplace/download` | Download a skill from GitHub into your library |

</details>

<details>
<summary><strong>Docker and Railway</strong></summary>

> [!WARNING]
> A public URL puts an unauthenticated file-writing API on the internet. Add auth first, and never point `SKILLS_DIR` at a real home directory.

```bash
docker build -t claude-skills .
docker run -p 3002:3002 \
  -e SKILLS_DIR=/skills \
  -v ~/.claude/skills:/skills \
  claude-skills
```

**Railway** — create a project from the repo and it builds the `Dockerfile` automatically. Add a volume at `/data` and set `SKILLS_DIR=/data/skills` so skills survive deploys. `PORT` is set for you.

</details>

---

## Adding a skill to the set

Drop a folder with a `SKILL.md` into `skills/`, add its id to `skills/manifest.json`, and refresh the Starter Set page — no rebuild needed. Full instructions, including how to add an external fetch-on-install skill, are in [`skills/README.md`](skills/README.md).

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). There's a skill for that in the box.

---

## License

[MIT](LICENSE) — use it, change it, ship it commercially, keep your changes private. Keep the copyright notice, and if it breaks something that's on you.

The skills written for this repo are MIT too. `humanizer` and `ponytail` carry their own MIT notices. `ui-ux-pro-max` is MIT © [NextLevelBuilder](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) and is fetched from its own repo, so its licence travels with it.

## Acknowledgements

- [NextLevelBuilder](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) for `ui-ux-pro-max`
- [skillsmp.com](https://skillsmp.com) for the community skill index
- [shadcn/ui](https://ui.shadcn.com) for the component primitives

## Author

**Dulaj Dilrukshan** ([@DulajDil](https://github.com/DulajDil))
