import type { LogEntry, RunState, Step } from '../api';

export type Verb = 'writing' | 'reading' | 'searching' | 'checking' | 'running' | 'thinking' | 'waiting' | 'done' | 'stopped';
export type StepKind = 'think' | 'write' | 'scan' | 'check' | 'wait';

export interface Activity {
  stepId: string;
  verb: Verb;
  file?: string;
  detail?: string;
  at?: string;
}

export interface TouchedFile {
  path: string;
  verb: 'writing' | 'reading';
  stepId: string;
  at: string;
}

const KIND_BY_AGENT: Record<string, StepKind> = {
  'feature-designer': 'think',
  'bug-diagnoser': 'think',
  'reference-researcher': 'scan',
  implementer: 'write',
  simplifier: 'write',
  committer: 'write',
  'pr-writer': 'write',
  reviewer: 'scan',
  'security-reviewer': 'scan',
  verifier: 'check',
};

export function stepKind(step: Step): StepKind {
  return step.type === 'approve' ? 'wait' : KIND_BY_AGENT[step.agent] ?? 'think';
}

const CHECK_CMD = /\b(npm (run )?(verify|test|typecheck|lint|build)|npx (tsc|vitest|jest|eslint)|vitest|jest|pytest|cargo test|go test)\b/;
// `cat > f`, `cat >> f`, `tee f`, `> f` — agents often write files through the shell.
const SHELL_WRITE = /(?:\btee\s+(?:-a\s+)?|(?<![0-9&])>{1,2}\s*)(['"]?)([^\s'"<>|;&]+)\1/g;

function shellWrites(command: string): string[] {
  const cd = command.match(/^\s*cd\s+(['"]?)([^\s'";&]+)\1\s*(?:&&|;|\n|\s)/)?.[2];
  const out: string[] = [];
  for (const m of command.matchAll(SHELL_WRITE)) {
    const target = m[2];
    if (/^(\/dev\/|\/tmp\/|&)|\.log$/.test(target)) continue;
    out.push(cd && !target.startsWith('/') && !target.startsWith('~') ? `${cd.replace(/\/$/, '')}/${target}` : target);
  }
  return out;
}

export function shortPath(file: string, run: RunState): string {
  const roots = [run.cwd, run.repoRoot].filter(Boolean).map((r) => r.replace(/\/$/, '') + '/');
  for (const root of roots) if (file.startsWith(root)) return file.slice(root.length);
  return file.replace(/^\/Users\/[^/]+/, '~');
}

/** What a tool log line says the agent is doing. */
function readTool(entry: LogEntry, run: RunState): Omit<Activity, 'stepId' | 'at'> | undefined {
  const i = entry.text.indexOf(': ');
  if (i < 0) return undefined;
  const tool = entry.text.slice(0, i);
  const arg = entry.text.slice(i + 2);
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) return { verb: 'writing', file: shortPath(arg, run) };
  if (tool === 'Read') return { verb: 'reading', file: shortPath(arg, run) };
  if (['Grep', 'Glob', 'WebFetch', 'WebSearch'].includes(tool)) return { verb: 'searching', detail: arg };
  if (tool === 'Bash') {
    const written = shellWrites(arg).at(-1);
    if (written) return { verb: 'writing', file: shortPath(written, run) };
    if (CHECK_CMD.test(arg)) return { verb: 'checking', detail: arg.replace(/^.*?(?=npm|npx|vitest|jest|pytest|cargo|go )/, '') };
    return { verb: 'running', detail: arg };
  }
  return { verb: 'running', detail: entry.text };
}

export function currentActivity(run: RunState, logs: LogEntry[]): Activity {
  const step = run.definition.steps[run.currentIndex];
  if (run.status === 'completed') return { stepId: '-', verb: 'done' };
  if (['failed', 'stopped', 'interrupted'].includes(run.status)) return { stepId: step?.id ?? '-', verb: 'stopped', detail: run.error };
  if (run.status === 'awaiting_approval' || run.status === 'awaiting_permission') return { stepId: run.approval?.stepId ?? run.permission?.stepId ?? step?.id ?? '-', verb: 'waiting' };
  if (!step) return { stepId: '-', verb: 'thinking' };
  for (let k = logs.length - 1; k >= 0; k--) {
    const e = logs[k];
    if (e.stepId !== step.id) continue;
    if (e.kind === 'tool') {
      const a = readTool(e, run);
      if (a) return { stepId: step.id, at: e.t, ...a };
    }
    if (e.kind === 'text') return { stepId: step.id, verb: 'thinking', detail: e.text, at: e.t };
    if (e.kind === 'system') break;
  }
  return { stepId: step.id, verb: 'thinking' };
}

export function touchedFiles(run: RunState, logs: LogEntry[], limit = 12): TouchedFile[] {
  const seen = new Map<string, TouchedFile>();
  for (const e of logs) {
    if (e.kind !== 'tool') continue;
    const a = readTool(e, run);
    if (!a?.file || (a.verb !== 'writing' && a.verb !== 'reading')) continue;
    const prev = seen.get(a.file);
    seen.delete(a.file);
    seen.set(a.file, { path: a.file, verb: prev?.verb === 'writing' ? 'writing' : a.verb, stepId: e.stepId, at: e.t });
  }
  return [...seen.values()].reverse().slice(0, limit);
}

/** Status-line words per kind of work; the line cycles through them while the step runs. */
export const KIND_WORDS: Record<StepKind, string[]> = {
  think: ['Designing', 'Pondering', 'Sketching', 'Mulling it over', 'Planning'],
  write: ['Implementing', 'Crafting', 'Scribbling', 'Wiring it up', 'Composing'],
  scan: ['Reviewing', 'Inspecting', 'Scrutinising', 'Combing through'],
  check: ['Verifying', 'Testing', 'Double-checking'],
  wait: ['Waiting for you'],
};

export const VERB_LABEL: Record<Verb, string> = {
  writing: 'is writing',
  reading: 'is reading',
  searching: 'is searching',
  checking: 'is running checks',
  running: 'is running a command',
  thinking: 'is thinking',
  waiting: 'is waiting for you',
  done: 'finished',
  stopped: 'stopped',
};
