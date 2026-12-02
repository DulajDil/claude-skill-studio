import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const TYPES = new Set(['feat', 'fix', 'refactor', 'docs', 'build', 'chore', 'test', 'perf', 'ci']);
const TYPE_BY_WORKFLOW: Record<string, string> = { 'bug-fix': 'fix', 'quick-fix': 'fix', 'support-ticket-debug': 'fix', 'support-logs': 'fix', refactor: 'refactor', 'write-docs': 'docs' };
const STOP = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'using', 'use', 'as', 'to', 'of', 'in', 'on', 'my', 'a', 'an', 'it', 'its', 'pr', 'add', 'adds', 'new', 'from', 'into', 'by', 'be', 'is', 'are', 'we', 'our', 'please', 'can', 'you', 'whole', 'at', 'so', 'all', 'now', 'check', 'latest']);

function words(text: string, max: number): string[] {
  return text
    .replace(/(^|\s)\/[a-z0-9-]+/g, ' ') // `/skill` mentions
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w.length > 1 && !STOP.has(w))
    .slice(0, max);
}

/**
 * A branch name in the repos' own style, `<type>/<short-name>` (feat/keypay, fix/hibob-timeout): from a
 * Conventional Commits PR title when there is one, otherwise from the workflow and the task's first line.
 */
export function branchName({ title, task = '', workflow = '' }: { title?: string; task?: string; workflow?: string }): string {
  const cc = title ? /^(\w+)(?:\(([^)]+)\))?!?:\s*(.+)$/.exec(title.trim()) : null;
  if (cc && TYPES.has(cc[1])) {
    const scope = words(cc[2] ?? '', 2);
    const topic = words(cc[3], 4).filter((w) => !scope.includes(w) && w !== cc[1]);
    return `${cc[1]}/${[...scope, ...topic.slice(0, scope.length ? 2 : 3)].join('-') || 'change'}`;
  }
  const type = TYPE_BY_WORKFLOW[workflow] ?? 'feat';
  const topic = words(task.split('\n')[0], 5).filter((w) => w !== type).slice(0, 3);
  return `${type}/${topic.join('-') || workflow || 'change'}`;
}

/** `name`, or `name-2`, `name-3`… when a local or remote branch already has it. */
export async function freeBranch(cwd: string, name: string, except?: string): Promise<string> {
  const local = (await run('git', ['branch', '--list', '--format=%(refname:short)'], { cwd }).catch(() => ({ stdout: '' }))).stdout.split('\n');
  const remote = (await run('git', ['ls-remote', '--heads', 'origin'], { cwd, timeout: 15_000 }).catch(() => ({ stdout: '' }))).stdout
    .split('\n')
    .map((l) => l.split('refs/heads/')[1])
    .filter(Boolean);
  const taken = new Set([...local, ...remote].filter((b) => b && b !== except));
  let candidate = name;
  for (let n = 2; taken.has(candidate); n++) candidate = `${name}-${n}`;
  return candidate;
}
