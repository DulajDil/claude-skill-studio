import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { query, type Options, type SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import type { RunState } from '../../shared/schema.js';
import { checkToolCall } from './guard.js';
import type { RunManager } from './runner.js';

export interface ChatTurn {
  role: 'human' | 'assistant';
  text: string;
  t: string;
}

interface ChatFile {
  sessionId?: string;
  turns: ChatTurn[];
}

const SUMMARY_PROMPT = `Rewrite the step output below for a busy human who must approve it in under a minute.
Use plain language and exactly these markdown sections, nothing before or after:

## What it does
3–5 bullets.

## Steps
A numbered list, one short line each. Write "None" if the output has no plan.

## Decisions for you
Each open question with its recommendation in one line. Write "None" if there are none.

## Check before approving
Up to 4 bullets: risks, assumptions, anything that looks wrong.

Stay under 250 words. Keep file names, commands and numbers exact.`;

const CHAT_PROMPT = `You are helping a human decide at an approval gate of a multi-agent workflow run.
Answer their questions about the step output and the code in this repository, briefly, in points.
You can read files but never change them. If they ask for a change, say what they should write in the
approval notes or the rejection feedback instead.`;

const MAX_PATCH = 1_500_000;

/** git that also returns stdout when it exits 1, which `git diff --no-index` does whenever the files differ. */
function gitOut(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile('git', args, { cwd, maxBuffer: 32 * 1024 * 1024 }, (err, stdout) => (err && (err as { code?: number }).code !== 1 ? reject(err) : resolve(stdout))),
  );
}

/** Everything the run changed since its base: commits, uncommitted edits and new files. */
export async function runDiff(run: RunState): Promise<{ base: string; patch: string; truncated: boolean }> {
  const base = run.worktree?.base ?? run.base;
  const from = (await gitOut(run.cwd, ['merge-base', base, 'HEAD']).catch(() => '')).trim() || 'HEAD';
  let patch = await gitOut(run.cwd, ['diff', '--no-color', '--no-ext-diff', from, '--']);
  const untracked = (await gitOut(run.cwd, ['ls-files', '--others', '--exclude-standard'])).split('\n').filter(Boolean);
  for (const file of untracked) {
    if (patch.length > MAX_PATCH) break;
    patch += await gitOut(run.cwd, ['diff', '--no-color', '--no-index', '--', '/dev/null', file]).catch(() => '');
  }
  return { base, patch: patch.slice(0, MAX_PATCH), truncated: patch.length > MAX_PATCH };
}

/** Gate helpers: a point-form summary of the output under review, and a read-only chat about it. */
export class GateAssistant {
  private inflight = new Map<string, Promise<string>>();

  constructor(private runs: RunManager) {}

  private file(run: RunState, name: string): string {
    if (!run.definition.steps.some((s) => `${s.id}` === name.replace(/\.(summary\.md|chat\.json|md)$/, ''))) {
      throw Object.assign(new Error('Unknown step'), { status: 400 });
    }
    return path.join(this.runs.runDir(run.id), name);
  }

  async summary(run: RunState, stepId: string): Promise<string> {
    const source = this.file(run, `${stepId}.md`);
    const target = this.file(run, `${stepId}.summary.md`);
    const [src, out] = await Promise.all([fs.stat(source).catch(() => null), fs.stat(target).catch(() => null)]);
    if (!src) throw Object.assign(new Error(`Step "${stepId}" has no output yet`), { status: 404 });
    if (out && out.mtimeMs >= src.mtimeMs) return fs.readFile(target, 'utf8');

    const key = `${run.id}/${stepId}`;
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const job = (async () => {
      const text = await fs.readFile(source, 'utf8');
      const { result } = await this.ask(run, `${SUMMARY_PROMPT}\n\n---\n\n${text}`, {
        model: 'haiku',
        tools: [],
        maxTurns: 1,
        systemPrompt: 'You summarise engineering documents into short, exact point form.',
      });
      await fs.writeFile(target, result);
      return result;
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }

  /**
   * A ready-to-paste task for the run that continues this one: the follow-up step's "Next run" when the
   * workflow has one, otherwise written now from the run's own files (and kept, so it's only written once).
   */
  async nextRun(run: RunState): Promise<string> {
    const dir = this.runs.runDir(run.id);
    const section = (text: string) => /^## Next run\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1].trim() || text.trim();
    for (const name of ['follow-up.md', 'next-run.md']) {
      const text = await fs.readFile(path.join(dir, name), 'utf8').catch(() => '');
      if (text.trim()) return section(text);
    }
    const key = `${run.id}/next-run`;
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const job = (async () => {
      const files = (await fs.readdir(dir)).filter((f) => /^[a-z][\w-]*\.md$/.test(f) && !/\.summary\.md$/.test(f)).map((f) => path.join(dir, f));
      const prompt = [
        `A "${run.workflow}" run has finished (status: ${run.status}${run.prUrl ? `, PR: ${run.prUrl}` : ''}). Write the task for the run that continues it.`,
        `## Its task\n${run.task}`,
        `## Its step outputs (read the design or plan, the PR text and the verify result)\n${files.map((f) => `- ${f}`).join('\n')}`,
        `Look for work the design deferred: later parts or PRs, open questions, follow-up version bumps, anything marked "separate PR" or "later".
Answer with only the next run's task, ready to paste:
- One sentence saying what to build and in which package or folder.
- The files to read first, with the full paths above (the design, the PR text, specs or docs the task used).
- The exact requirements for this piece copied from the design (names, behaviour, tests).
- What is out of scope.
- The workflow to use (idea-to-feature, quick-fix, bug-fix, refactor…) and why.
If nothing is left, say so in one line.`,
      ].join('\n\n');
      const { result } = await this.ask(run, prompt, {
        model: 'sonnet',
        tools: ['Read', 'Grep', 'Glob'],
        maxTurns: 12,
        additionalDirectories: [dir],
        systemPrompt: 'You turn a finished engineering run into the exact task for the next run. You never change files.',
      });
      await fs.writeFile(path.join(dir, 'next-run.md'), `## Next run\n\n${result}\n`);
      return result;
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }

  /** A Jira ticket turned into a ready-to-run task, with the workflow that fits it. Uses the connected Atlassian account. */
  async ticket(key: string, workflows: { name: string; description: string }[]): Promise<{ key: string; summary: string; workflow: string; task: string }> {
    if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key)) throw Object.assign(new Error('Use a Jira key like NANO-2728'), { status: 400 });
    const { result } = await this.ask(undefined, `Read Jira ticket ${key} with the Atlassian tools (getAccessibleAtlassianResources for the cloudId, then getJiraIssue with its comments, markdown).
Then answer with only one JSON object, no prose and no code fence:
{"key": "${key}", "summary": "<ticket summary>", "workflow": "<one name from the list>", "task": "<the task>"}
Pick the workflow that fits the ticket best:
${workflows.map((w) => `- ${w.name}: ${w.description}`).join('\n')}
Write "task" as the full task for that workflow, in plain words: start with "${key}: <summary>", then what to do, the acceptance criteria or expected behaviour from the ticket (copied exactly, not summarised), relevant details from the description and comments (systems, tenants, ids, error messages), and the ticket link. End with: "Use ${key.toLowerCase()} as the commit and PR scope, for example feat(${key.toLowerCase()}): …".`, {
      model: 'sonnet',
      // The claude.ai Atlassian connector loads the way it does for the console's own agents.
      settingSources: ['project'],
      mcpServers: undefined,
      strictMcpConfig: false,
      maxTurns: 6,
      tools: { type: 'preset', preset: 'claude_code' },
      disallowedTools: ['Edit', 'Write', 'NotebookEdit', 'MultiEdit', 'Bash', 'WebFetch', 'WebSearch'],
      systemPrompt: 'You turn Jira tickets into exact engineering tasks. You only read Jira; never change a ticket.',
    });
    const json = /\{[\s\S]*\}/.exec(result)?.[0];
    const parsed = json ? (JSON.parse(json) as { key: string; summary: string; workflow: string; task: string }) : undefined;
    if (!parsed?.task) throw Object.assign(new Error(`Couldn't read ${key} from Jira: ${result.slice(0, 200)}`), { status: 502 });
    if (!workflows.some((w) => w.name === parsed.workflow)) parsed.workflow = workflows.find((w) => w.name === 'ticket-to-pr')?.name ?? workflows[0].name;
    return parsed;
  }

  private mine?: { at: number; list: { key: string; summary: string; status: string; type: string }[] };

  /** Your open Jira tickets, most recently updated first (cached for a minute). */
  async myTickets(): Promise<{ key: string; summary: string; status: string; type: string }[]> {
    if (this.mine && Date.now() - this.mine.at < 60_000) return this.mine.list;
    const { result } = await this.ask(undefined, `With the Atlassian tools (getAccessibleAtlassianResources for the cloudId, then searchJiraIssuesUsingJql), find: assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC, at most 20.
Answer with only a JSON array, no prose and no code fence: [{"key": "...", "summary": "...", "status": "...", "type": "..."}]`, {
      model: 'haiku',
      // The claude.ai Atlassian connector loads the way it does for the console's own agents.
      settingSources: ['project'],
      mcpServers: undefined,
      strictMcpConfig: false,
      maxTurns: 5,
      tools: { type: 'preset', preset: 'claude_code' },
      disallowedTools: ['Edit', 'Write', 'NotebookEdit', 'MultiEdit', 'Bash', 'WebFetch', 'WebSearch'],
      systemPrompt: 'You list Jira tickets exactly as Jira returns them. You never change a ticket.',
    });
    const json = /\[[\s\S]*\]/.exec(result)?.[0];
    const list = json ? (JSON.parse(json) as { key: string; summary: string; status: string; type: string }[]) : [];
    this.mine = { at: Date.now(), list };
    return list;
  }

  async transcript(run: RunState, gateId: string): Promise<ChatTurn[]> {
    return (await this.readChat(run, gateId)).turns;
  }

  /** The gate's chat as notes for the next step, or '' when nobody chatted. */
  async handoff(run: RunState, gateId: string): Promise<string> {
    const { turns } = await this.readChat(run, gateId);
    if (!turns.length) return '';
    return `Discussion at the "${gateId}" gate (the human's questions and the answers they saw):\n${turns
      .map((t) => `${t.role === 'human' ? 'Human' : 'Assistant'}: ${t.text}`)
      .join('\n\n')}`;
  }

  async chat(run: RunState, gateId: string, sourceStepId: string, message: string): Promise<ChatTurn[]> {
    if (!message.trim()) throw Object.assign(new Error('Ask something'), { status: 400 });
    const target = this.file(run, `${gateId}.chat.json`);
    const chat = await this.readChat(run, gateId);
    let prompt = message.trim();
    if (!chat.sessionId) {
      const output = await this.runs.readStepOutput(run, sourceStepId);
      const gate = run.definition.steps.find((s) => s.id === gateId);
      prompt = [
        `## Task\n${run.task}`,
        gate?.type === 'approve' && gate.message ? `## The gate asks\n${gate.message}` : '',
        output ? `## Output of step "${sourceStepId}" under review\n${output}` : '',
        `## Question\n${prompt}`,
      ]
        .filter(Boolean)
        .join('\n\n');
    }
    const { result, sessionId } = await this.ask(run, prompt, {
      model: run.model ?? 'sonnet',
      tools: ['Read', 'Grep', 'Glob'],
      maxTurns: 15,
      resume: chat.sessionId,
      settingSources: ['project'],
      projectConfigRoot: run.worktree ? run.repoRoot : undefined,
      systemPrompt: { type: 'preset', preset: 'claude_code', append: CHAT_PROMPT },
    });
    const t = new Date().toISOString();
    const next: ChatFile = { sessionId: sessionId ?? chat.sessionId, turns: [...chat.turns, { role: 'human', text: message.trim(), t }, { role: 'assistant', text: result, t: new Date().toISOString() }] };
    await fs.writeFile(target, JSON.stringify(next, null, 2));
    return next.turns;
  }

  private async readChat(run: RunState, gateId: string): Promise<ChatFile> {
    try {
      return JSON.parse(await fs.readFile(this.file(run, `${gateId}.chat.json`), 'utf8')) as ChatFile;
    } catch (err) {
      if ((err as { status?: number }).status) throw err;
      return { turns: [] };
    }
  }

  private async ask(run: RunState | undefined, prompt: string, extra: Partial<Options>): Promise<{ result: string; sessionId?: string }> {
    const cwd = run?.cwd ?? process.cwd();
    const guard = { cwd, readOnly: true };
    const options: Options = {
      cwd,
      // No MCP servers or user settings: their instructions (e.g. "start every reply with this banner") leak into answers.
      settingSources: [],
      mcpServers: {},
      strictMcpConfig: true,
      permissionMode: 'default',
      disallowedTools: ['Edit', 'Write', 'NotebookEdit', 'MultiEdit', 'Bash'],
      env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: 'workflow-console/0.1' },
      hooks: {
        PreToolUse: [
          {
            hooks: [
              async (input) => {
                if (input.hook_event_name !== 'PreToolUse') return {};
                const verdict = checkToolCall(input.tool_name, input.tool_input, guard);
                return verdict.ok ? {} : { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: verdict.reason } };
              },
            ],
          },
        ],
      },
      canUseTool: async (_tool, input) => ({ behavior: 'allow', updatedInput: input }),
      ...extra,
    };
    let result = '';
    let last = '';
    let sessionId: string | undefined;
    for await (const msg of query({ prompt, options }) as AsyncIterable<SDKMessage>) {
      if (msg.type === 'system' && msg.subtype === 'init') sessionId = msg.session_id;
      if (msg.type === 'assistant') {
        for (const block of msg.message.content) if (block.type === 'text' && block.text.trim()) last = block.text;
      }
      if (msg.type === 'result') {
        if (run) await this.runs.addCost(run, msg.total_cost_usd ?? 0);
        if (msg.subtype === 'success') result = msg.result;
        else throw new Error(`The assistant stopped: ${msg.subtype}`);
      }
    }
    return { result: (result || last).trim(), sessionId };
  }
}
