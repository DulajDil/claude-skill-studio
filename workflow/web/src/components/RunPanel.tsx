import { ArrowDown, ArrowLeft, ArrowRightLeft, Check, Download, ExternalLink, Eye, FileText, GitBranch, GitCompare, GitPullRequest, Loader2, PenLine, Play, RotateCw, ScrollText, Square, X } from 'lucide-react';
import { DiffView } from './DiffView';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { api, downloadName, type Attachment, type LogEntry, type RepoInfo, type RunState, type SkillInfo } from '../api';
import { SkillTextarea } from './SkillTextarea';
import { ModelSelect } from './ModelSelect';
import { modelLabel } from '../../../shared/schema';
import { Attachments } from './Attachments';
import { ErrorBoundary } from './ErrorBoundary';
import { GatePanel } from './GatePanel';
import { OutputPreview } from './OutputPreview';
import { RepoSelect } from './RepoPicker';
import { STATUS_STYLE, subtitle } from './FlowDiagram';
import { StepGlyph } from './StepGlyph';
import { currentActivity, KIND_WORDS, stepKind, touchedFiles, VERB_LABEL, type Activity, type TouchedFile } from './activity';

export function useRunStream(runId: string | undefined) {
  const [run, setRun] = useState<RunState>();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  useEffect(() => {
    setRun(undefined);
    setLogs([]);
    if (!runId) return;
    let es: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    let heard = Date.now();
    const connect = () => {
      es?.close();
      heard = Date.now();
      es = new EventSource(`/api/runs/${runId}/events`);
      // The server replays the whole log on every (re)connect, so start over instead of appending duplicates.
      es.onopen = () => setLogs([]);
      es.onmessage = (e) => {
        heard = Date.now();
        const ev = JSON.parse(e.data);
        if (ev.type === 'state') setRun(ev.run);
        else if (ev.type === 'log') setLogs((prev) => [...prev, ev.entry]);
      };
      // A failed response (502 while the console restarts) closes EventSource for good; reconnect ourselves.
      es.onerror = () => {
        if (!done && es?.readyState === EventSource.CLOSED) retry = setTimeout(connect, 2000);
      };
    };
    connect();
    // The server pings every 15 s; silence means the stream died without an error, so open a new one.
    const watchdog = setInterval(() => {
      if (Date.now() - heard > 40_000) connect();
    }, 5_000);
    return () => {
      done = true;
      clearTimeout(retry);
      clearInterval(watchdog);
      es?.close();
    };
  }, [runId]);
  return { run, logs };
}

const RUN_STATUS: Record<RunState['status'], string> = {
  scheduled: 'bg-sky-50 text-sky-800',
  running: 'bg-accent-soft text-accent',
  awaiting_approval: 'bg-violet-100 text-violet-700',
  awaiting_permission: 'bg-violet-100 text-violet-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  stopped: 'bg-paper-sunk text-ink-soft',
  interrupted: 'bg-amber-100 text-amber-800',
};

export function StatusPill({ status }: { status: RunState['status'] }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-medium ${RUN_STATUS[status]}`}>{status.replace('_', ' ')}</span>;
}

interface Props {
  repo?: RepoInfo;
  repos: RepoInfo[];
  onSelectRepo: (id: string) => void;
  onReposChanged: (selectId?: string) => Promise<void>;
  workflow: string;
  /** The workflow runs in the repo's own checkout (uncommitted changes included). */
  inPlace: boolean;
  dirty: boolean;
  runs: RunState[];
  run?: RunState;
  logs: LogEntry[];
  selectedStep?: string;
  onSelectRun: (id: string | undefined) => void;
  onSelectStep: (id: string | undefined) => void;
  onRunsChanged: () => void;
  /** Switch the form to another workflow (a Jira ticket suggests one). */
  onPickWorkflow: (name: string) => void;
}

const DEFAULT_BUDGET = 25;
/** A Date as the value of an <input type="datetime-local">. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function RunPanel({ repo, repos, onSelectRepo, onReposChanged, workflow, inPlace, dirty, runs, run, logs, selectedStep, onSelectRun, onSelectStep, onRunsChanged, onPickWorkflow }: Props) {
  const [task, setTask] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  // In-place workflows (create-pr) exist to publish, and still stop for approval before pushing.
  const [dryRun, setDryRun] = useState(!inPlace);
  useEffect(() => {
    setDryRun(!inPlace);
  }, [workflow, inPlace]);
  const [references, setReferences] = useState('');
  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [model, setModel] = useState<string>();
  useEffect(() => {
    api.skills(repo?.id).then(setSkills).catch(() => setSkills([]));
  }, [repo?.id]);
  useEffect(() => {
    setReferences(repo?.references.join(', ') ?? '');
  }, [repo?.id, repo?.references]);
  const [budget, setBudget] = useState(String(DEFAULT_BUDGET));
  useEffect(() => {
    setBudget(String(repo?.budgetUsd ?? DEFAULT_BUDGET));
  }, [repo?.id, repo?.budgetUsd]);
  const [startAt, setStartAt] = useState('');
  const [ticket, setTicket] = useState<{ key: string; summary: string; workflow: string }>();
  const [jiraKey, setJiraKey] = useState('');
  const [myTickets, setMyTickets] = useState<{ key: string; summary: string; status: string; type: string }[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
      onRunsChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    act(async () => {
      if (!repo) throw new Error('Pick a repository first');
      const created = await api.startRun({
        workflow,
        repo: repo.id,
        task,
        dryRun,
        references: references.split(/[\s,]+/).map((r) => r.trim()).filter(Boolean),
        model,
        attachments: attachments.map((a) => a.path),
        budgetUsd: Number(budget) > 0 ? Number(budget) : undefined,
        startAt: startAt ? new Date(startAt).toISOString() : undefined,
      });
      setTask('');
      setAttachments([]);
      setStartAt('');
      setTicket(undefined);
      onSelectRun(created.id);
    });

  // Pre-fill the new-run form with the next piece of work; the human reads and edits it before pressing Run.
  const continueRun = (from: RunState) =>
    act(async () => {
      const { task: next } = await api.nextRun(from.id);
      setTask(next);
      onSelectRun(undefined);
    });

  // A Jira ticket becomes the task, and the form switches to the workflow that fits it.
  const useTicket = (key: string) =>
    act(async () => {
      const t = await api.jiraTicket(key.trim().toUpperCase());
      setTask(t.task);
      setTicket({ key: t.key, summary: t.summary, workflow: t.workflow });
      setJiraKey('');
      if (t.workflow !== workflow) onPickWorkflow(t.workflow);
    });

  // Check the job again after its next run: same tenant and job, with last time's findings to compare against.
  const recheckRun = (from: RunState) => {
    setTask(
      `${from.task}\n\n## Re-check\nFollow-up to support ticket debug run ${from.id}. Read what it found first: \`curl -s http://127.0.0.1:3020/api/runs/${from.id}/files/investigate.md\`. Look at the job's runs since then: did the fixes work, and is anything still failing?`,
    );
    setStartAt(localInput(new Date(Date.now() + 60 * 60_000)));
    onSelectRun(undefined);
  };

  if (run) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <div className="flex items-center gap-3">
          <button className="btn-ghost py-1" onClick={() => onSelectRun(undefined)}>
            <ArrowLeft size={13} /> All runs
          </button>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft" title={run.task}>{run.task.split('\n')[0]}</span>
          {error && <span className="text-[12.5px] text-red-600">{error}</span>}
        </div>
        <ErrorBoundary resetKey={run.id}>
          <RunDetail run={run} logs={logs} busy={busy} act={act} selectedStep={selectedStep} onSelectStep={onSelectStep} onContinue={() => continueRun(run)} onRecheck={() => recheckRun(run)} />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-line bg-paper-raised p-4">
        {repo && (
          <p className="mb-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-ink-soft">
            Runs on <RepoSelect repos={repos} selected={repo} onSelect={onSelectRepo} onChanged={onReposChanged} />
            {repo.branch && <> from <span className="font-mono text-ink">{repo.branch}</span></>}
            <span className="text-ink-faint"> · {repo.path.replace(/^\/Users\/[^/]+/, '~')}</span>
            {inPlace ? (
              <span className="text-emerald-700"> · runs in your checkout{repo.dirty ? ': your uncommitted changes are included' : ' (no uncommitted changes right now)'}</span>
            ) : (
              repo.dirty && <span className="text-amber-700"> · uncommitted changes are not included (runs start from the last commit)</span>
            )}
          </p>
        )}
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[12.5px]">
          <label htmlFor="jira-key" className="text-ink-soft">From Jira</label>
          <input
            id="jira-key"
            className="field w-32 py-1 font-mono text-[12.5px] uppercase"
            placeholder="NANO-1234"
            value={jiraKey}
            onChange={(e) => setJiraKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && jiraKey.trim()) void useTicket(jiraKey);
            }}
          />
          <button className="btn-ghost py-1" disabled={busy || !/^[a-z][a-z0-9]+-\d+$/i.test(jiraKey.trim())} onClick={() => void useTicket(jiraKey)}>
            Fill in the task
          </button>
          <select
            className="select w-64 py-1 text-[12.5px]"
            aria-label="Pick one of your open Jira tickets"
            value=""
            onFocus={() => {
              if (!myTickets) api.jiraMine().then(setMyTickets).catch(() => setMyTickets([]));
            }}
            onChange={(e) => e.target.value && void useTicket(e.target.value)}
          >
            <option value="">{myTickets ? `My open tickets (${myTickets.length})` : 'My open tickets…'}</option>
            {myTickets?.map((t) => (
              <option key={t.key} value={t.key}>
                {t.key}: {t.summary} ({t.status})
              </option>
            ))}
          </select>
          {busy && jiraKey === '' && !ticket && <span className="text-ink-faint">Reading Jira…</span>}
          {ticket && (
            <span className="chip gap-1.5 border-sky-200 bg-sky-50 text-sky-900" title={ticket.summary}>
              {ticket.key}
              <span className="max-w-[260px] truncate font-sans">{ticket.summary}</span>
              <button type="button" className="rounded p-0.5 hover:bg-sky-100" aria-label={`Clear ${ticket.key}`} onClick={() => setTicket(undefined)}>
                <X size={11} />
              </button>
            </span>
          )}
        </div>
        <Attachments files={attachments} onChange={setAttachments}>
          <SkillTextarea
            className="field min-h-[84px] w-full resize-y leading-relaxed"
            placeholder={`${inPlace ? 'Optional: what these changes are about, a ticket key, anything the PR should mention…' : `Describe the task for ${workflow}: the idea, ticket, or bug report…`}  Type / to add skills.`}
            value={task}
            onChange={setTask}
            skills={skills}
          />
        </Attachments>
        <div className="mt-3 flex items-center gap-2">
          <label className="shrink-0 text-[12.5px] text-ink-soft" htmlFor="run-refs">Reference repos</label>
          <input
            id="run-refs"
            className="field flex-1 font-mono text-[12.5px]"
            placeholder="owner/name, owner/name — studied by reference-researcher (github.com links in the task are added too)"
            value={references}
            onChange={(e) => setReferences(e.target.value)}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button className="btn-primary" disabled={busy || (!task.trim() && !inPlace) || !repo} onClick={start}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} {startAt ? 'Schedule' : 'Run'}
          </button>
          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-soft">
            Model
            <ModelSelect
              value={model}
              onChange={setModel}
              emptyLabel="each step's own"
              className="select w-44 py-1 text-[12.5px]"
              title="Use one model for every agent step of this run (overrides step and agent models)"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-soft" title="The run pauses for you when it has spent this much. You can add more and carry on.">
            Budget $
            <input
              type="number"
              min={1}
              step={1}
              className="field w-20 py-1 text-[12.5px]"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              aria-label="Budget in US dollars"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-soft" title="Leave empty to start now">
            Start
            <input
              type="datetime-local"
              className="field py-1 text-[12.5px]"
              value={startAt}
              min={localInput(new Date())}
              onChange={(e) => setStartAt(e.target.value)}
              aria-label="Start time (empty starts now)"
            />
            {startAt && (
              <button type="button" className="rounded p-0.5 text-ink-faint hover:text-ink" aria-label="Start now instead" onClick={() => setStartAt('')}>
                <X size={12} />
              </button>
            )}
          </label>
          <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-soft" title="Publish steps are skipped: nothing is pushed and no PR is opened.">
            <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} /> Dry run (skip publish)
          </label>
          {dirty && <span className="text-[12.5px] text-amber-700">Unsaved edits — runs use the saved version.</span>}
          {error && <span className="text-[12.5px] text-red-600">{error}</span>}
        </div>
      </section>

      {runs.length > 0 && (
        <section>
          <h3 className="mb-2 text-[12px] font-medium uppercase tracking-wide text-ink-faint">Runs</h3>
          <div className="overflow-hidden rounded-xl border border-line bg-paper-raised">
            {runs.map((r) => (
              <button
                key={r.id}
                className="flex w-full items-center gap-3 border-b border-line px-4 py-2 text-left last:border-b-0 hover:bg-paper"
                onClick={() => onSelectRun(r.id)}
              >
                <StatusPill status={r.status} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{r.task.split('\n')[0]}</span>
                {r.dryRun && <span className="text-[11.5px] text-ink-faint">dry run</span>}
                <span className="font-mono text-[11.5px] text-ink-faint">${r.totalCostUsd.toFixed(2)}</span>
                <span className="font-mono text-[11.5px] text-ink-faint">{new Date(r.createdAt).toLocaleString()}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

function RunDetail({
  run,
  logs,
  busy,
  act,
  selectedStep,
  onSelectStep,
  onContinue,
  onRecheck,
}: {
  run: RunState;
  logs: LogEntry[];
  busy: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
  selectedStep?: string;
  onSelectStep: (id: string | undefined) => void;
  onContinue: () => void;
  onRecheck: () => void;
}) {
  const stepIds = run.definition.steps.map((s) => s.id);
  const focusStep = selectedStep && stepIds.includes(selectedStep) ? selectedStep : undefined;
  const visible = useMemo(() => logs.filter((l) => !focusStep || l.stepId === focusStep || l.stepId === '-'), [logs, focusStep]);
  const activity = useMemo(() => currentActivity(run, logs), [run, logs]);
  const files = useMemo(() => touchedFiles(run, logs), [run, logs]);
  const logRef = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  const finished = ['completed', 'failed', 'stopped'].includes(run.status);
  const [bottom, setBottom] = useState<'output' | 'log' | 'changes'>(finished ? 'output' : 'log');
  useEffect(() => {
    if (finished) setBottom('output');
  }, [finished]);
  const [pickedFile, setPickedFile] = useState<string>();
  // Show what the human picked, else the focused step's output, else the latest step that produced one.
  const outputFile =
    pickedFile ??
    (focusStep && run.steps[focusStep]?.attempts.length ? `${focusStep}.md` : undefined) ??
    [...run.definition.steps].reverse().filter((s) => s.type !== 'approve' && run.steps[s.id]?.attempts.some((a) => a.endedAt)).map((s) => `${s.id}.md`)[0];
  const openFile = (file: string) => {
    setPickedFile(file);
    setBottom('output');
  };
  const awaitingGate = run.status === 'awaiting_approval';
  useLayoutEffect(() => {
    const el = logRef.current;
    if (el && following) el.scrollTop = el.scrollHeight;
  }, [visible.length, following, focusStep, awaitingGate, bottom]);
  const onLogScroll = () => {
    const el = logRef.current;
    if (el) setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
  };

  const approvalStep = run.approval?.stepId;
  const approvalIdx = stepIds.indexOf(approvalStep ?? '');
  // What to preview: the agent step before an approval gate (or before a gate with nothing to review); the gate itself after a review loop.
  const prevAgent =
    run.approval?.kind === 'approve' || run.approval?.kind === 'no_changes'
      ? [...run.definition.steps.slice(0, approvalIdx)].reverse().find((s) => s.type !== 'approve' && run.steps[s.id]?.attempts.length)
      : run.definition.steps[approvalIdx];
  const prevAttempt = prevAgent ? run.steps[prevAgent.id]?.attempts.at(-1) : undefined;
  const awaiting = run.status === 'awaiting_approval' && run.approval;

  return (
    <section className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <StageRail
        run={run}
        activity={activity}
        focusStep={focusStep}
        onSelectStep={(id) => {
          setPickedFile(undefined);
          onSelectStep(id);
        }}
        openFile={bottom === 'output' ? outputFile : undefined}
        onOpenFile={openFile}
        busy={busy}
        act={act}
      />

      <div className="rise-in flex min-h-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-paper-raised px-4 py-2 text-[13px]">
          <StatusPill status={run.status} />
          <span className="font-mono text-[12px] text-ink-soft">{run.repoName} · {run.id}</span>
          {run.worktree ? (
            <span className="inline-flex items-center gap-1 font-mono text-[12px] text-ink-soft" title={run.worktree.path}>
              <GitBranch size={13} /> {run.worktree.branch} ← {run.worktree.base}
            </span>
          ) : run.definition.inPlace ? (
            <span className="text-[12px] text-ink-soft">in place: your checkout · PR base <span className="font-mono">{run.base}</span></span>
          ) : (
            <span className="text-[12px] text-ink-faint">read-only, no worktree</span>
          )}
          <span
            className={`font-mono text-[12px] ${run.budgetUsd && run.totalCostUsd >= run.budgetUsd * 0.8 ? 'font-semibold text-amber-800' : 'text-ink-soft'}`}
            title={run.budgetUsd ? `Spent $${run.totalCostUsd.toFixed(2)} of a $${run.budgetUsd.toFixed(2)} budget` : 'No budget set'}
          >
            ${run.totalCostUsd.toFixed(2)}{run.budgetUsd ? ` / $${run.budgetUsd.toFixed(2)}` : ''}
          </span>
          {run.status === 'scheduled' && run.startAt && <span className="text-[12px] text-sky-800">starts {new Date(run.startAt).toLocaleString()}</span>}
          {run.dryRun && <span className="chip border-line bg-paper text-ink-soft">dry run</span>}
          {run.model && <span className="chip border-line bg-paper text-ink-soft">all steps: {modelLabel(run.model)}</span>}
          {run.prUrl && (
            <a className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[12.5px] font-medium text-emerald-800 hover:underline" href={run.prUrl} target="_blank" rel="noreferrer">
              <GitPullRequest size={13} /> {run.prUrl.replace('https://github.com/', '')} <ExternalLink size={11} />
            </a>
          )}
          <div className="ml-auto flex gap-2">
            {['scheduled', 'running', 'awaiting_approval', 'awaiting_permission'].includes(run.status) && (
              <button className="btn-ghost py-1" disabled={busy} onClick={() => act(() => api.stop(run.id))}><Square size={13} /> Stop</button>
            )}
            {run.status === 'completed' && run.dryRun && run.definition.steps.some((s) => s.type === 'agent' && s.publish && run.steps[s.id]?.status === 'skipped') && (
              <button className="btn-ghost py-1" disabled={busy} title="Go back to the approval before publish, with dry run off" onClick={() => act(() => api.publishLater(run.id))}>
                <GitPullRequest size={13} /> Publish now…
              </button>
            )}
            {['interrupted', 'stopped', 'failed'].includes(run.status) && (
              <button className="btn-primary py-1" disabled={busy} onClick={() => act(() => api.resume(run.id))}><RotateCw size={13} /> Resume</button>
            )}
            {['support-ticket-debug', 'support-logs'].includes(run.workflow) && ['completed', 'stopped', 'failed', 'awaiting_approval'].includes(run.status) && (
              <button className="btn-ghost py-1" disabled={busy} title="Start a new check of this job in about an hour, after its next run, to see whether the fix worked" onClick={onRecheck}>
                <RotateCw size={13} /> Check again after the next job run
              </button>
            )}
            {['completed', 'stopped', 'failed'].includes(run.status) && (
              <button
                className={`${run.status === 'completed' ? 'btn-primary' : 'btn-ghost'} py-1`}
                disabled={busy}
                title="Write the task for the next piece of work and open it in a new run, ready to edit"
                onClick={onContinue}
              >
                {busy ? <Loader2 size={13} className="animate-spin" /> : <ArrowRightLeft size={13} />} {busy ? 'Writing the next task…' : 'Continue in a new run'}
              </button>
            )}
          </div>
          {run.skills?.length ? (
            <p className="w-full text-[12px] text-ink-soft">
              Skills:{' '}
              {run.skills.map((k) => (
                <span key={k} className="chip mr-1 border-violet-200 bg-violet-50 text-violet-700">/{k}</span>
              ))}
            </p>
          ) : null}
          {run.referenceCheckouts?.length ? (
            <p className="w-full text-[12px] text-ink-soft">
              References:{' '}
              {run.referenceCheckouts.map((c) => (
                <span key={c.ref} className={`chip mr-1 ${c.error ? 'border-red-200 bg-red-50 text-red-700' : 'border-line bg-paper text-ink-soft'}`} title={c.error ?? c.path}>
                  {c.ref}{c.sha ? ` @ ${c.sha}` : ' ✕'}
                </span>
              ))}
            </p>
          ) : run.references.length ? (
            <p className="w-full text-[12px] text-ink-faint">References: {run.references.join(', ')}</p>
          ) : null}
          {run.error && <p className="w-full text-[12.5px] text-red-600">{run.error}</p>}
        </div>

        {!['done', 'stopped'].includes(activity.verb) && <NowCard run={run} activity={activity} />}

        {run.permission && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="text-[13px] font-medium text-amber-900">
              <span className="font-mono">{run.permission.stepId}</span> wants to use <span className="font-mono">{run.permission.toolName}</span>
            </p>
            <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-amber-200 bg-white p-2 font-mono text-[12px] text-ink">{JSON.stringify(run.permission.input, null, 2)}</pre>
            <div className="mt-2 flex gap-2">
              <button className="btn-primary" disabled={busy} onClick={() => act(() => api.permission(run.id, run.permission!.requestId, true))}><Check size={14} /> Allow</button>
              <button className="btn-ghost" disabled={busy} onClick={() => act(() => api.permission(run.id, run.permission!.requestId, false))}><X size={14} /> Deny</button>
            </div>
          </div>
        )}

        {awaiting ? (
          <GatePanel key={`${run.approval!.stepId}-${prevAttempt?.n ?? 0}`} run={run} source={prevAttempt ? prevAgent : undefined} busy={busy} act={act} />
        ) : (
          <div className={`grid min-h-0 flex-1 gap-2 ${bottom === 'output' ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,260px)_minmax(0,1fr)]'}`}>
            {bottom !== 'output' && <FilesPanel files={files} current={activity.verb === 'writing' || activity.verb === 'reading' ? activity.file : undefined} />}
            <div className="flex min-h-[200px] flex-col gap-1.5">
              <div role="group" aria-label="Activity" className="flex shrink-0 items-center gap-1">
                {(['output', 'log', ...(run.worktree || run.definition.inPlace ? ['changes' as const] : [])] as const).map((t) => (
                  <button
                    key={t}
                    aria-pressed={bottom === t}
                    onClick={() => setBottom(t)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] transition-colors ${bottom === t ? 'bg-paper-selected font-medium text-ink' : 'text-ink-soft hover:bg-paper-sunk'}`}
                  >
                    {t === 'output' ? <FileText size={13} /> : t === 'log' ? <ScrollText size={13} /> : <GitCompare size={13} />}
                    {t === 'output' ? 'Output' : t === 'log' ? 'Log' : 'Changes'}
                  </button>
                ))}
                {bottom === 'output' && outputFile && (
                  <>
                    <span className="ml-2 truncate font-mono text-[12px] text-ink-soft">{outputFile}</span>
                    <a className="ml-auto inline-flex shrink-0 items-center gap-1 text-[12px] text-ink-soft underline" href={api.fileUrl(run.id, outputFile)} target="_blank" rel="noreferrer">
                      raw <ExternalLink size={11} />
                    </a>
                    <a className="btn-ghost shrink-0 py-0.5" href={api.fileUrl(run.id, outputFile)} download={downloadName(run, outputFile)} title="Save this step's output as a Markdown file">
                      <Download size={13} /> Download
                    </a>
                  </>
                )}
              </div>
              {bottom === 'output' ? (
                outputFile ? (
                  <OutputPreview runId={run.id} file={outputFile} version={run.updatedAt} className="min-h-0 flex-1 rounded-xl" />
                ) : (
                  <p className="rounded-xl border border-line bg-paper-raised px-4 py-3 text-[12.5px] text-ink-faint">No step has finished yet. Its output appears here when it does.</p>
                )
              ) : bottom === 'changes' && (run.worktree || run.definition.inPlace) ? (
                <DiffView runId={run.id} version={run.updatedAt} />
              ) : (
                <div className="relative min-h-0 flex-1">
                  <div ref={logRef} onScroll={onLogScroll} className="absolute inset-0 overflow-auto rounded-xl border border-line bg-[#fcfbf8] p-3 font-mono text-[12px] leading-relaxed">
                    {visible.length === 0 && <p className="text-ink-faint">No log yet.</p>}
                    {visible.map((l, i) => (
                      <LogLine key={i} entry={l} showStep={!focusStep} />
                    ))}
                    <LiveLine run={run} activity={activity} />
                  </div>
                  {!following && (
                    <button className="btn-primary absolute bottom-12 right-4 py-1 shadow-sm" onClick={() => setFollowing(true)}>
                      <ArrowDown size={13} /> Jump to latest
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function StageRail({
  run,
  activity,
  focusStep,
  onSelectStep,
  openFile,
  onOpenFile,
  busy,
  act,
}: {
  run: RunState;
  activity: Activity;
  focusStep?: string;
  onSelectStep: (id: string | undefined) => void;
  openFile?: string;
  onOpenFile: (file: string) => void;
  busy: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const steps = run.definition.steps;
  const canRerun = ['failed', 'stopped', 'interrupted', 'completed'].includes(run.status);
  const navRef = useRef<HTMLElement>(null);
  const currentId = steps[Math.min(run.currentIndex, steps.length - 1)]?.id;
  useEffect(() => {
    const nav = navRef.current;
    const item = nav?.querySelector<HTMLElement>(`[data-step="${CSS.escape(currentId ?? '')}"]`);
    if (nav && item) nav.scrollTo({ top: Math.max(0, item.offsetTop - nav.clientHeight / 3), behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [currentId]);
  return (
    <nav ref={navRef} aria-label="Stages" className="relative min-h-0 overflow-y-auto rounded-xl border border-line bg-paper-raised p-2">
      <button
        className={`mb-1 block w-full rounded-lg px-3 py-1.5 text-left text-[12.5px] ${!focusStep ? 'bg-paper-selected font-medium text-ink' : 'text-ink-soft hover:bg-paper'}`}
        onClick={() => onSelectStep(undefined)}
      >
        All steps
      </button>
      <ol>
        {steps.map((s, i) => {
          const st = run.steps[s.id];
          const status = st?.status ?? 'pending';
          const style = STATUS_STYLE[status] ?? STATUS_STYLE.pending;
          const active = activity.stepId === s.id && !['done', 'stopped'].includes(activity.verb);
          const loop = s.type !== 'approve' && s.loopTo ? `${run.loopCounts[s.id] ?? 0}/${s.maxLoops ?? 2}` : undefined;
          return (
            <li key={s.id} data-step={s.id} className="stage-in relative" style={{ '--i': i } as CSSProperties}>
              {i < steps.length - 1 && <span aria-hidden className={`absolute bottom-[-4px] left-[22px] top-[38px] w-px ${status === 'done' ? 'bg-emerald-300' : 'bg-line-strong'}`} />}
              <div className={`group relative flex items-start rounded-lg ${focusStep === s.id ? 'bg-paper-selected' : 'hover:bg-paper'} ${active ? 'ring-1 ring-accent/30' : ''}`}>
                <button className="flex min-w-0 flex-1 items-start gap-2.5 px-2 py-2 text-left" onClick={() => onSelectStep(focusStep === s.id ? undefined : s.id)} aria-current={active ? 'step' : undefined}>
                  <StepGlyph kind={stepKind(s)} verb={active ? activity.verb : undefined} active={active} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-mono text-[12.5px] font-semibold text-ink">{s.id}</span>
                      {loop && <span className="rounded bg-loop-soft px-1 font-mono text-[11px] leading-4 text-loop" title="Times this step sent work back">↺ {loop}</span>}
                    </span>
                    <span className="block truncate text-[11.5px] text-ink-soft">{subtitle(s, run.model)}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-faint">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
                      {style.label}
                      {st && st.attempts.length > 1 ? ` · ×${st.attempts.length}` : ''}
                      {st?.attempts.at(-1)?.verdict ? ` · ${st.attempts.at(-1)!.verdict!.replace('_', ' ')}` : ''}
                      {st && st.attempts.reduce((n, a) => n + a.costUsd, 0) > 0 && (
                        <span className="ml-auto font-mono text-ink-faint" title="Spent on this step">${st.attempts.reduce((n, a) => n + a.costUsd, 0).toFixed(2)}</span>
                      )}
                    </span>
                  </span>
                </button>
                {canRerun && s.type !== 'approve' && (
                  <button
                    className="mr-1 mt-2 rounded p-1 text-ink-faint opacity-0 transition-opacity hover:bg-paper-sunk hover:text-ink focus:opacity-100 group-hover:opacity-100"
                    title={`Re-run from "${s.id}" (later steps run again too)`}
                    aria-label={`Re-run from ${s.id}`}
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Re-run this run from "${s.id}"? Every step after it runs again.`)) void act(() => api.rerunFrom(run.id, s.id));
                    }}
                  >
                    <RotateCw size={12} />
                  </button>
                )}
              </div>
              {st?.attempts.at(-1)?.files.length ? (
                <div className="flex flex-wrap gap-x-2 pb-1.5 pl-[46px] pr-2">
                  {st.attempts.at(-1)!.files.map((f) => (
                    <button
                      key={f}
                      className={`inline-flex max-w-full items-center gap-0.5 rounded text-left font-mono text-[11.5px] hover:underline ${openFile === f ? 'font-semibold text-ink' : 'text-accent'}`}
                      onClick={() => onOpenFile(f)}
                      title={`Show ${f}`}
                    >
                      <FileText size={11} className="shrink-0" />
                      <span className="truncate">{f}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function NowCard({ run, activity }: { run: RunState; activity: Activity }) {
  const step = run.definition.steps.find((s) => s.id === activity.stepId);
  const attempt = step ? run.steps[step.id]?.attempts.at(-1) : undefined;
  const live = !['done', 'stopped', 'waiting'].includes(activity.verb);
  const now = useNow(live);
  const headline =
    activity.verb === 'done' ? 'Run finished' : activity.verb === 'stopped' ? `Run ${run.status}${step ? ` at ${step.id}` : ''}` : `${step?.id ?? 'agent'} ${VERB_LABEL[activity.verb]}`;
  return (
    <div className="flex shrink-0 items-center gap-3 rounded-xl border border-line bg-paper-raised px-3 py-2">
      <StepGlyph kind={step ? stepKind(step) : 'think'} verb={activity.verb} active size="lg" />
      <div className="min-w-0 flex-1">
        <p role="status" aria-atomic="true" className="text-[13px] text-ink-soft">{headline}</p>
        {activity.file ? (
          <p className="flex min-w-0 items-center gap-1.5 font-mono text-[15px] font-medium text-ink" title={activity.file}>
            <span className="truncate">{activity.file}</span>
            {activity.verb === 'writing' && <span aria-hidden className="glyph-run inline-block h-4 w-[2px] shrink-0 bg-accent" />}
          </p>
        ) : activity.detail ? (
          <p className="truncate text-[13px] text-ink" title={activity.detail}>{activity.detail}</p>
        ) : activity.verb === 'waiting' ? (
          <p className="text-[13px] text-ink">Read the preview below, then approve or send it back with notes.</p>
        ) : null}
      </div>
      {live && attempt && !attempt.endedAt && (
        <span className="shrink-0 font-mono text-[12px] text-ink-faint" title="Time in this step">{elapsed(now - Date.parse(attempt.startedAt))}</span>
      )}
    </div>
  );
}

const SPINNER = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The running step's live status line, pinned to the bottom of the log: "✻ Implementing… employees.ts (2m 14s)". */
function LiveLine({ run, activity }: { run: RunState; activity: Activity }) {
  const step = run.definition.steps.find((s) => s.id === activity.stepId);
  const live = run.status === 'running' && step && step.type !== 'approve';
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!live || reducedMotion()) return;
    const t = setInterval(() => setTick((n) => n + 1), 120);
    return () => clearInterval(t);
  }, [live]);
  const now = useNow(Boolean(live));
  if (!live) return null;
  const attempt = run.steps[step.id]?.attempts.at(-1);
  const words = KIND_WORDS[stepKind(step)];
  const word = words[Math.floor(tick / 25) % words.length];
  return (
    <div className="sticky -bottom-3 -mx-3 -mb-3 mt-2 flex items-center gap-2 border-t border-line bg-[#fcfbf8]/95 px-3 py-2 text-[12.5px] backdrop-blur-sm">
      <span aria-hidden className="w-3 text-center text-[14px] leading-none text-ember">{SPINNER[tick % SPINNER.length]}</span>
      <span className="font-medium text-ember">{word}…</span>
      {activity.file && <span className="min-w-0 truncate text-ink-soft" title={activity.file}>{activity.file.split('/').pop()}</span>}
      <span className="ml-auto shrink-0 text-ink-faint">
        {step.id}
        {attempt && !attempt.endedAt ? ` · ${elapsed(now - Date.parse(attempt.startedAt))}` : ''}
      </span>
    </div>
  );
}

function FilesPanel({ files, current }: { files: TouchedFile[]; current?: string }) {
  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-line bg-paper-raised">
      <h3 className="shrink-0 border-b border-line px-3 py-2 text-[11.5px] font-medium uppercase tracking-wide text-ink-faint">Files touched</h3>
      <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {files.length === 0 && <li className="px-2 py-1.5 text-[12px] text-ink-faint">None yet.</li>}
        {files.map((f) => {
          const slash = f.path.lastIndexOf('/');
          return (
            <li key={f.path} className={`flex items-center gap-2 rounded-md px-2 py-1 text-[12px] ${f.path === current ? 'bg-accent-soft' : ''}`} title={f.path}>
              {f.verb === 'writing' ? <PenLine size={12} className="shrink-0 text-accent" aria-label="written" /> : <Eye size={12} className="shrink-0 text-ink-faint" aria-label="read" />}
              <span className="min-w-0 flex-1 truncate font-mono">
                <span className="text-ink">{f.path.slice(slash + 1)}</span>
                {slash > 0 && <span className="text-ink-faint"> {f.path.slice(0, slash)}</span>}
              </span>
              <span className="shrink-0 text-[11.5px] text-ink-faint">{f.stepId}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const KIND_STYLE: Record<LogEntry['kind'], string> = {
  text: 'text-ink whitespace-pre-wrap',
  tool: 'text-sky-800',
  tool_result: 'text-red-700',
  result: 'text-emerald-700',
  error: 'text-red-700 font-medium',
  system: 'text-ink-faint',
  human: 'text-violet-700 font-medium',
};

function LogLine({ entry, showStep }: { entry: LogEntry; showStep: boolean }) {
  return (
    <div className="flex gap-2 border-b border-dashed border-line/70 py-1 last:border-b-0">
      <span className="shrink-0 text-ink-faint">{entry.t.slice(11, 19)}</span>
      {showStep && entry.stepId !== '-' && <span className="shrink-0 text-ink-soft">{entry.stepId}</span>}
      {entry.focus && <span className="shrink-0 text-ink-faint">[{entry.focus}]</span>}
      <span className={`min-w-0 [overflow-wrap:anywhere] ${KIND_STYLE[entry.kind]}`}>{entry.kind === 'tool' ? `› ${entry.text}` : entry.text}</span>
    </div>
  );
}
