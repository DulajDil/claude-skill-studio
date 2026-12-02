import { Check, Download, ExternalLink, FileText, GitCompare, ListChecks, Loader2, MessageSquare, RotateCw, Send, X } from 'lucide-react';
import { DiffView } from './DiffView';
import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, downloadName, type ChatTurn, type RunState, type Step } from '../api';
import { OutputPreview } from './OutputPreview';
import { StepGlyph } from './StepGlyph';

type Tab = 'summary' | 'full' | 'changes' | 'ask';

interface Props {
  run: RunState;
  /** The agent step whose output is under review. */
  source?: Step;
  busy: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}

/** An approval gate: a point-form summary, the full output, a read-only chat about it, then approve or reject. */
export function GatePanel({ run, source, busy, act }: Props) {
  const gate = run.approval!;
  if (gate.kind === 'budget') return <BudgetGate run={run} busy={busy} act={act} />;
  return <ReviewGate run={run} source={source} busy={busy} act={act} />;
}

/** The run reached its spending cap: add more and carry on from the paused step, or stop. */
function BudgetGate({ run, busy, act }: Omit<Props, 'source'>) {
  const [add, setAdd] = useState(String(Math.max(5, Math.round((run.budgetUsd ?? 20) / 2))));
  return (
    <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4">
      <p className="text-[13.5px] font-medium text-amber-900">Budget reached</p>
      <p className="mt-1 text-[13px] text-amber-900/90">{run.approval!.message}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="budget-add" className="text-[13px] text-amber-900">Add $</label>
        <input id="budget-add" type="number" min={1} step={1} className="field w-24 bg-white py-1" value={add} onChange={(e) => setAdd(e.target.value)} />
        <button className="btn-primary" disabled={busy || !(Number(add) > 0)} onClick={() => act(() => api.approve(run.id, add))}>
          <Check size={14} /> Add ${Number(add) > 0 ? Number(add).toFixed(0) : '…'} and continue
        </button>
        <button className="btn-ghost" disabled={busy} onClick={() => act(() => api.stop(run.id))}>
          <X size={14} /> Stop the run
        </button>
      </div>
    </div>
  );
}

function ReviewGate({ run, source, busy, act }: Props) {
  const gate = run.approval!;
  const attempt = source ? run.steps[source.id]?.attempts.at(-1) : undefined;
  const hasChanges = Boolean(run.worktree || run.definition.inPlace);
  const [tab, setTab] = useState<Tab>(source ? 'summary' : hasChanges ? 'changes' : 'full');
  const [notes, setNotes] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);

  useEffect(() => {
    api.chat(run.id, gate.stepId).then(setTurns).catch(() => setTurns([]));
  }, [run.id, gate.stepId]);

  const tabs: { id: Tab; label: string; Icon: typeof FileText }[] = [
    ...(source ? [{ id: 'summary' as Tab, label: 'Summary', Icon: ListChecks }] : []),
    ...(source ? [{ id: 'full' as Tab, label: `Full ${source.id}.md`, Icon: FileText }] : []),
    ...(hasChanges ? [{ id: 'changes' as Tab, label: 'Changes', Icon: GitCompare }] : []),
    ...(source ? [{ id: 'ask' as Tab, label: `Ask${turns.length ? ` (${turns.length / 2})` : ''}`, Icon: MessageSquare }] : []),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-violet-300 bg-violet-50/70 p-4">
      <p className="text-[13px] font-medium text-violet-900">
        <span className="font-mono">{gate.stepId}</span> · {gate.message}
      </p>

      {tabs.length > 0 && (
        <>
          <div role="group" aria-label="Review" className="mt-3 flex items-center gap-1">
            {tabs.map(({ id, label, Icon }) => (
              <button
                key={id}
               
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] transition-colors ${tab === id ? 'bg-white font-medium text-violet-900 shadow-sm' : 'text-violet-900/70 hover:bg-white/60'}`}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
            {source && (
              <>
                <a className="ml-auto inline-flex items-center gap-1 font-mono text-[12px] text-violet-900/80 underline" href={api.fileUrl(run.id, `${source.id}.md`)} target="_blank" rel="noreferrer">
                  open <ExternalLink size={11} />
                </a>
                <a className="btn-ghost py-0.5" href={api.fileUrl(run.id, `${source.id}.md`)} download={downloadName(run, `${source.id}.md`)} title="Save this output as a Markdown file">
                  <Download size={13} /> Download
                </a>
              </>
            )}
          </div>
          <div className="mt-2 flex min-h-0 flex-1 flex-col">
            {tab === 'summary' && source && <Summary run={run} stepId={source.id} version={attempt?.endedAt} onFull={() => setTab('full')} />}
            {tab === 'full' && source && <OutputPreview runId={run.id} file={`${source.id}.md`} version={attempt?.endedAt} className="min-h-0 flex-1" />}
            {tab === 'changes' && <DiffView runId={run.id} version={run.updatedAt} />}
            {/* Kept mounted while hidden so a half-typed question and a pending answer survive switching tabs. */}
            {source && <Chat visible={tab === 'ask'} run={run} gateId={gate.stepId} sourceId={source.id} turns={turns} onTurns={setTurns} />}
          </div>
        </>
      )}

      <label htmlFor="gate-notes" className="mt-3 shrink-0 text-[12.5px] font-medium text-violet-900">
        Notes <span className="font-normal text-violet-900/80">· optional to approve (sent to the next step) · required to reject ({gate.kind === 'approve' ? `re-runs "${source?.id}" with them` : 'loops back with them'})</span>
      </label>
      <textarea
        id="gate-notes"
        className="field mt-1 min-h-[56px] w-full shrink-0 bg-white"
        placeholder="e.g. Keep Part B as a separate PR"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className="mt-2 flex shrink-0 flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={busy} onClick={() => act(async () => { await api.approve(run.id, notes); setNotes(''); })}>
          <Check size={14} /> {gate.kind === 'approve' ? 'Approve' : 'Continue anyway'}
        </button>
        <button className="btn-ghost" disabled={busy || !notes.trim()} onClick={() => act(async () => { await api.reject(run.id, notes); setNotes(''); })}>
          <X size={14} /> Reject with feedback
        </button>
        {gate.kind !== 'approve' && (
          <button
            className="btn-ghost"
            disabled={busy}
            title={`Run "${gate.stepId}" again by itself, with your notes if any, without going back to earlier steps`}
            onClick={() => act(async () => { await api.rerunFrom(run.id, gate.stepId, notes); setNotes(''); })}
          >
            <RotateCw size={14} /> Re-run {gate.stepId}
          </button>
        )}
        {turns.length > 0 && <span className="text-[12px] text-violet-900/70">Your chat goes to the next step with your decision.</span>}
      </div>
    </div>
  );
}

function Summary({ run, stepId, version, onFull }: { run: RunState; stepId: string; version?: string; onFull: () => void }) {
  const [text, setText] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    setText(undefined);
    setError(undefined);
    api.summary(run.id, stepId).then((r) => setText(r.text)).catch((e: Error) => setError(e.message));
  }, [run.id, stepId, version]);

  if (error) {
    return (
      <p className="rounded-lg border border-line bg-white px-4 py-3 text-[12.5px] text-red-600">
        Couldn't summarise: {error}.{' '}
        <button className="underline" onClick={onFull}>Read the full output</button>
      </p>
    );
  }
  if (text === undefined) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-line bg-white px-4 py-3 text-[13px] text-ink-soft" role="status">
        <StepGlyph kind="think" verb="thinking" active /> Summarising {stepId}.md into points…
      </div>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-line bg-white px-5 py-4">
      <div className="md-preview">
        <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
      </div>
    </div>
  );
}

function Chat({ visible, run, gateId, sourceId, turns, onTurns }: { visible: boolean; run: RunState; gateId: string; sourceId: string; turns: ChatTurn[]; onTurns: (t: ChatTurn[]) => void }) {
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<string>();
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, pending, visible]);

  const send = async () => {
    const message = draft.trim();
    if (!message || pending) return;
    setPending(message);
    setDraft('');
    setError(undefined);
    try {
      onTurns(await api.ask(run.id, gateId, sourceId, message));
    } catch (e) {
      setError((e as Error).message);
      setDraft(message);
    } finally {
      setPending(undefined);
    }
  };

  return (
    <div className={`${visible ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col rounded-lg border border-line bg-white`}>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {turns.length === 0 && !pending && (
          <p className="text-[12.5px] text-ink-faint">
            Ask about the {sourceId} output before you decide, for example "why does core need to change?" The assistant can read the repo but can't change anything.
          </p>
        )}
        {turns.map((t) => (t.role === 'human' ? <Bubble key={`${t.t}-h`} text={t.text} /> : <Answer key={`${t.t}-a`} text={t.text} />))}
        {pending && (
          <>
            <Bubble text={pending} />
            <div className="flex items-center gap-2 text-[12.5px] text-ember" role="status">
              <Loader2 size={13} className="animate-spin" /> Reading the repo and thinking…
            </div>
          </>
        )}
        <div ref={endRef} />
      </div>
      {error && <p className="px-4 pb-1 text-[12px] text-red-600">{error}</p>}
      <div className="flex shrink-0 items-end gap-2 border-t border-line p-2">
        <label htmlFor="gate-ask" className="sr-only">Ask about this output</label>
        <textarea
          id="gate-ask"
          className="field max-h-32 min-h-[38px] flex-1 resize-none"
          rows={1}
          placeholder="Ask about this output… (Enter to send, Shift+Enter for a new line)"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button className="btn-primary" disabled={!draft.trim() || Boolean(pending)} onClick={() => void send()} aria-label="Send">
          <Send size={14} />
        </button>
      </div>
    </div>
  );
}

function Bubble({ text }: { text: string }) {
  return <div className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-lg bg-violet-100 px-3 py-2 text-[13px] text-violet-950">{text}</div>;
}

function Answer({ text }: { text: string }) {
  return (
    <div className="md-preview max-w-[95%]">
      <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
    </div>
  );
}
