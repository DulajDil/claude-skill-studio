# Skill Studio for Claude Code

A small web app for managing your [Claude Code](https://claude.com/claude-code) skills: browse them, write new ones, and install them in one click. It comes with **Hitman's Skill Set**, the 18 skills I use every day.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

![Skill Studio: the skills library](docs/screenshots/skills.png)

---

## What is a skill?

A skill is a Markdown file that teaches Claude Code how to do a specific job, like writing a commit message or reviewing code. Claude reads the skill's description and uses it automatically when it fits what you asked.

Skill Studio gives you a simple interface for creating, editing and installing these skills, so you don't have to edit the files by hand.

---

## What you can do

| Page | What it does |
| - | - |
| **My Skills** | See, search, create, edit and delete your skills |
| **Starter Set** | Install the bundled skills with one click |
| **Agents** | Combine skills into agents and export them as `CLAUDE.md` |
| **Workflows** | Build and run multi-step agent workflows, with approval steps along the way |
| **Usage** | See your Claude Code token use and cost, read from your local logs |
| **Marketplace** | Search community skills on [skillsmp.com](https://skillsmp.com) and install them (open `/marketplace`) |

| Starter Set | Skill editor |
| - | - |
| ![Starter Set page](docs/screenshots/starter-set.png) | ![Skill editor](docs/screenshots/skill-editor.png) |

![Agents page](docs/screenshots/agents.png)

![Workflows page](docs/screenshots/workflows.png)

---

## Quick start

You need Node.js 20+.

```bash
git clone https://github.com/DulajDil/claude-skill-studio.git
cd claude-skill-studio
npm run install:all
npm run dev
```

This starts the app and the workflow console together. Open <http://localhost:3002>, go to **Starter Set**, click **Install all**, and restart Claude Code.

**Just want the skills, without the app?** Copy them straight into Claude Code:

```bash
mkdir -p ~/.claude/skills
for d in skills/*/; do cp -R "${d%/}" ~/.claude/skills/; done
```

`ui-ux-pro-max` isn't in the folder: it comes from [its author's repo](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), and the app downloads it when you install it.

---

## The skills

| Area | Skills |
| - | - |
| **Git and PRs** | `commit`, `commit-and-push`, `generate-commit-message`, `pr-description` |
| **Reviewing and fixing** | `code-reviewer`, `thermo-nuclear-code-quality-review`, `code-simplifier`, `debug`, `test`, `explain` |
| **Writing code and docs** | `airbnb-javascript-style`, `ponytail`, `readme-generator`, `humanizer` |
| **Design and prompts** | `frontend-design`, `ui-ux-pro-max`, `prompt-optimizer`, `find-skills` |

What each one does, and how to add your own: [`skills/README.md`](skills/README.md).

---

## Settings

Optional; the defaults work. Copy `.env.example` to `app/server/.env` to change them.

| Setting | Default | What it does |
| - | - | - |
| `PORT` | `3002` | Port the app runs on |
| `SKILLS_DIR` | `~/.claude-shared/skills` | Where your skills are stored (use an absolute path) |
| `AGENTS_DIR` | `~/.claude/agents` | Where your agents are stored |
| `SKILLSMP_API_KEY` | — | Raises the marketplace search limit |

> **Keep it on your own machine.** The app can create and delete files in your skills folder and has no login, so don't put it on a public URL.

---

## Project layout

```
skills/     Hitman's Skill Set: plain Markdown, one folder per skill
app/        the web app: React + Vite + Tailwind (client), Express (server)
workflow/   a separate console for running multi-step agent workflows
```

**Built with:** TypeScript · React · Vite · Tailwind CSS · shadcn/ui · Express

---

MIT licensed. See [LICENSE](LICENSE). Built by [Dulaj Appuhamy](https://github.com/DulajDil).
