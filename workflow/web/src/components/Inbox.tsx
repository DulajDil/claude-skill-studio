import { Bell, BellOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, type RunState } from '../api';
import { stepKind } from './activity';
import { StepGlyph } from './StepGlyph';

const NEEDS_YOU: RunState['status'][] = ['awaiting_approval', 'awaiting_permission', 'failed', 'interrupted'];
const NOTIFY_ON: RunState['status'][] = ['awaiting_approval', 'awaiting_permission', 'failed', 'completed'];
const NOTIFY_KEY = 'workflow-console.notify';
const RECENT_MS = 24 * 3600 * 1000;

const canNotify = () => typeof Notification !== 'undefined';
const storedNotify = () => {
  try {
    return localStorage.getItem(NOTIFY_KEY) === 'on';
  } catch {
    return false;
  }
};

function message(run: RunState): string {
  if (run.status === 'awaiting_approval') return `waiting for you at ${run.approval?.stepId}`;
  if (run.status === 'awaiting_permission') return `${run.permission?.stepId} wants ${run.permission?.toolName}`;
  if (run.status === 'failed') return `failed${run.error ? `: ${run.error.slice(0, 100)}` : ''}`;
  if (run.status === 'interrupted') return 'interrupted: resume it';
  if (run.status === 'running') return `${run.definition.steps[run.currentIndex]?.id ?? ''} running`;
  if (run.status === 'scheduled' && run.startAt) return `starts ${new Date(run.startAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
  return run.status;
}

/** A run's task as a one-line title, without Markdown marks. */
const title = (r: RunState) => r.task.split('\n').find((l) => l.trim())?.replace(/^\s*>\s*/, '').replace(/[*_`#]+/g, '').trim() ?? '';

function since(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d`;
}

/** Every run across all repos and workflows: what needs you, what's running, what just finished. Also desktop notifications. */
export function Inbox({ onOpen, openRunId, onRuns }: { onOpen: (run: RunState) => void; openRunId?: string; onRuns?: (runs: RunState[]) => void }) {
  const [runs, setRuns] = useState<RunState[]>([]);
  const [notify, setNotify] = useState(() => storedNotify() && canNotify() && Notification.permission === 'granted');
  const seen = useRef<Map<string, RunState['status']> | undefined>(undefined);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const onRunsRef = useRef(onRuns);
  onRunsRef.current = onRuns;

  useEffect(() => {
    let stop = false;
    const load = async () => {
      const all = await api.allRuns().catch(() => undefined);
      if (!all || stop) return;
      const prev = seen.current;
      if (prev && notify) {
        for (const r of all) {
          if (prev.get(r.id) !== r.status && NOTIFY_ON.includes(r.status)) {
            const n = new Notification(`${r.workflow} · ${r.repoName}`, { body: `${r.task.split('\n')[0].slice(0, 80)}\n${message(r)}`, tag: `${r.id}-${r.status}` });
            n.onclick = () => {
              window.focus();
              onOpenRef.current(r);
              n.close();
            };
          }
        }
      }
      seen.current = new Map(all.map((r) => [r.id, r.status]));
      setRuns(all);
      onRunsRef.current?.(all);
    };
    void load();
    const t = setInterval(load, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [notify]);

  const waiting = runs.filter((r) => NEEDS_YOU.includes(r.status));
  const running = runs.filter((r) => r.status === 'running');
  const scheduled = runs.filter((r) => r.status === 'scheduled');
  const recent = runs.filter((r) => ['completed', 'stopped'].includes(r.status) && Date.now() - Date.parse(r.updatedAt) < RECENT_MS).slice(0, 4);

  useEffect(() => {
    document.title = `${waiting.length ? `(${waiting.length}) ` : running.length ? '● ' : ''}Workflow Console`;
  }, [waiting.length, running.length]);

  const toggleNotify = async () => {
    if (!canNotify()) return;
    const next = !notify && (Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted');
    setNotify(next);
    try {
      localStorage.setItem(NOTIFY_KEY, next ? 'on' : 'off');
    } catch {
      /* private mode */
    }
  };

  const row = (r: RunState, live: boolean) => {
    const step = r.definition.steps[Math.min(r.currentIndex, r.definition.steps.length - 1)];
    return (
      <li key={r.id}>
        <button
          className={`flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left transition-colors ${
            openRunId === r.id ? 'bg-paper-selected ring-1 ring-line-strong' : live ? 'hover:bg-paper-sunk' : 'bg-violet-50/70 hover:bg-violet-100/70'
          }`}
          aria-current={openRunId === r.id ? 'page' : undefined}
          onClick={() => onOpen(r)}
        >
          {step && <StepGlyph kind={stepKind(step)} verb={r.status === 'awaiting_approval' ? 'waiting' : undefined} active={live || r.status.startsWith('awaiting')} still />}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-mono text-[11.5px] text-ink-soft">{r.workflow}</span>
              <span className="ml-auto shrink-0 text-[11.5px] text-ink-faint">{since(r.createdAt)}</span>
            </span>
            <span className="block truncate text-[12.5px] text-ink" title={r.task}>{title(r)}</span>
            <span className="flex min-w-0 gap-2 text-[11.5px]">
              <span className="shrink-0 text-ink-faint">{r.repoName.replace(/^integration-/, '')}</span>
              <span className={`truncate ${live ? 'text-ink-soft' : 'font-medium text-violet-800'}`}>{message(r)}</span>
            </span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="px-3 pb-4 pt-3">
      <div className="flex items-center gap-2 px-1">
        <h2 className="text-[15px] font-semibold text-ink">Runs</h2>
        <span className="text-[12px] text-ink-faint">in every repo</span>
        {canNotify() && (
          <button
            className="icon-btn ml-auto h-7 w-7"
            onClick={() => void toggleNotify()}
            title={notify ? 'Desktop notifications on: click to turn off' : 'Notify me when a run needs me or finishes'}
            aria-label={notify ? 'Turn off notifications' : 'Turn on notifications'}
            aria-pressed={notify}
          >
            {notify ? <Bell size={14} className="text-accent" /> : <BellOff size={14} />}
          </button>
        )}
      </div>
      <div className="mt-2 divide-y divide-line/80 [&>section]:py-2.5 [&>section:first-child]:pt-0">
        <Group title="Needs you" count={waiting.length} tone="bg-violet-600" empty="Nothing needs you right now.">
          {waiting.map((r) => row(r, false))}
        </Group>
        <Group title="Running" count={running.length} tone="bg-accent" empty="Nothing running.">
          {running.map((r) => row(r, true))}
        </Group>
        {scheduled.length > 0 && (
          <Group title="Scheduled" count={scheduled.length} tone="bg-sky-600" empty="">
            {scheduled.map((r) => row(r, true))}
          </Group>
        )}
        {recent.length > 0 && (
          <Group title="Recent" count={0} tone="" empty="">
            {recent.map((r) => (
              <li key={r.id}>
                <button className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-paper-sunk ${openRunId === r.id ? 'bg-paper-selected' : ''}`} onClick={() => onOpen(r)}>
                  <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${r.status === 'completed' ? 'bg-emerald-500' : 'bg-ink-faint'}`} />
                  <span className="sr-only">{r.status}: </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft" title={r.task}>{title(r)}</span>
                  <span className="shrink-0 text-[11.5px] text-ink-faint">{since(r.updatedAt)}</span>
                </button>
              </li>
            ))}
          </Group>
        )}
      </div>
    </div>
  );
}

function Group({ title, count, tone, empty, children }: { title: string; count: number; tone: string; empty: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children.length : children ? 1 : 0;
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-1.5 px-1 text-[12.5px] font-medium text-ink-soft">
        {title}
        {count > 0 && <span className={`rounded-full px-1.5 text-[11.5px] font-semibold leading-4 text-white ${tone}`}>{count}</span>}
      </h3>
      {items === 0 ? <p className="px-1 text-[12px] text-ink-faint">{empty}</p> : <ul className="space-y-1">{children}</ul>}
    </section>
  );
}
