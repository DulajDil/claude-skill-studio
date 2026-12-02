import { Plus, RotateCcw, Save, Trash2, UserCheck, Bot, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { stepSummary } from '../../shared/schema';
import { api, parseYaml, toYaml, validate, type AgentInfo, type RepoInfo, type RunState, type SkillInfo, type Step, type Workflow, type WorkflowFile } from './api';
import { FlowDiagram } from './components/FlowDiagram';
import { Inbox } from './components/Inbox';
import { RunPanel, useRunStream } from './components/RunPanel';
import { StepCard } from './components/StepCard';

type Tab = 'steps' | 'yaml' | 'runs';

const WORKFLOW_GROUPS: { title: string; names?: string[] }[] = [
  { title: 'Build', names: ['idea-to-feature', 'ticket-to-pr', 'bug-fix', 'quick-fix', 'refactor'] },
  { title: 'Check', names: ['review-changes', 'support-ticket-debug', 'spike'] },
  { title: 'Ship', names: ['create-pr', 'address-review', 'write-docs'] },
  { title: 'Other' },
];
const GROUPED = new Set(WORKFLOW_GROUPS.flatMap((g) => g.names ?? []));

const REPO_KEY = 'workflow-console.repo';
const storedRepo = () => {
  try {
    return localStorage.getItem(REPO_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

function readHash(): { name?: string; tab?: Tab; runId?: string } {
  const [, name, tab, runId] = window.location.hash.split('/');
  return { name: name || undefined, tab: (['steps', 'yaml', 'runs'] as Tab[]).includes(tab as Tab) ? (tab as Tab) : undefined, runId };
}

export default function App() {
  const initial = useMemo(readHash, []);
  const [repos, setRepos] = useState<RepoInfo[]>([]);
  const [repoId, setRepoId] = useState<string | undefined>(storedRepo);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [commonTools, setCommonTools] = useState<string[]>([]);
  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [files, setFiles] = useState<WorkflowFile[]>([]);
  const [selected, setSelected] = useState<string | undefined>(initial.name);
  const [tab, setTab] = useState<Tab>(initial.tab ?? 'steps');
  const [draft, setDraft] = useState<Workflow>();
  const [yamlText, setYamlText] = useState('');
  const [savedYaml, setSavedYaml] = useState('');
  const [problem, setProblem] = useState<string>();
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [allRuns, setAllRuns] = useState<RunState[]>([]);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string }>();
  const [runs, setRuns] = useState<RunState[]>([]);
  const [runId, setRunId] = useState<string | undefined>(initial.runId);
  const [selectedStep, setSelectedStep] = useState<string>();
  const { run, logs } = useRunStream(runId);

  const loadFiles = useCallback(async () => {
    const list = await api.workflows();
    setFiles(list);
    return list;
  }, []);

  const loadRepos = useCallback(async (selectId?: string) => {
    const list = await api.repos();
    setRepos(list);
    setRepoId((current) => {
      const want = selectId ?? current;
      return list.some((r) => r.id === want && r.exists) ? want : list.find((r) => r.isLibrary)?.id ?? list[0]?.id;
    });
  }, []);
  const repo = repos.find((r) => r.id === repoId);

  useEffect(() => {
    if (!repoId) return;
    try {
      localStorage.setItem(REPO_KEY, repoId);
    } catch {
      /* private mode */
    }
    api.agents(repoId).then((a) => { setAgents(a.agents); setCommonTools(a.commonTools); }).catch((e) => setNotice({ kind: 'err', text: e.message }));
    api.skills(repoId).then(setSkills).catch(() => setSkills([]));
  }, [repoId]);

  useEffect(() => {
    loadRepos().catch((e) => setNotice({ kind: 'err', text: `Can't reach the console server: ${e.message}` }));
    loadFiles().then((list) => { if (!initial.name && list[0]) setSelected(list[0].name); }).catch((e) => setNotice({ kind: 'err', text: `Can't reach the console server: ${e.message}` }));
  }, [loadFiles, loadRepos, initial.name]);

  // Workflows can be added outside this page (the CLI, another tab, an agent), so re-read them when the tab regains focus.
  useEffect(() => {
    const onFocus = () => void loadFiles().catch(() => {});
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadFiles]);

  // Load the selected workflow into the editor.
  const file = files.find((f) => f.name === selected);
  useEffect(() => {
    if (!file) return;
    setYamlText(file.yaml);
    setSavedYaml(file.yaml);
    setDraft(file.workflow);
    setProblem(file.error);
    if (!file.workflow) setTab('yaml');
    // Only when switching workflows or after a save/reload, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.name, file?.yaml]);

  useEffect(() => {
    if (!selected) return;
    window.history.replaceState(null, '', `#/${selected}/${tab}${tab === 'runs' && runId ? `/${runId}` : ''}`);
  }, [selected, tab, runId]);

  const loadRuns = useCallback(async () => {
    if (selected && repoId) setRuns(await api.runs(selected, repoId));
  }, [selected, repoId]);
  // A run opened from the inbox may switch repos; keep it selected across that switch.
  const pendingRun = useRef<string | undefined>(undefined);
  useEffect(() => {
    setRunId(pendingRun.current);
    pendingRun.current = undefined;
    setSelectedStep(undefined);
  }, [repoId]);
  const openRun = (r: RunState) => {
    if (r.workflow !== selected && dirty && !window.confirm('Discard unsaved changes?')) return;
    if (r.repoId !== repoId) pendingRun.current = r.id;
    setRepoId(r.repoId);
    setSelected(r.workflow);
    setTab('runs');
    setRunId(r.id);
    setSelectedStep(undefined);
  };
  useEffect(() => {
    void loadRuns();
    if (tab !== 'runs') return;
    const t = setInterval(loadRuns, 4000);
    return () => clearInterval(t);
  }, [loadRuns, tab]);

  const dirty = yamlText !== savedYaml;

  const select = (name: string) => {
    if (name === selected) return;
    if (dirty && !window.confirm('Discard unsaved changes?')) return;
    setSelected(name);
    setRunId(undefined);
    setSelectedStep(undefined);
    if (tab === 'yaml') setTab('steps');
  };

  const updateDraft = (next: Workflow) => {
    setDraft(next);
    setYamlText(toYaml(next));
    setProblem(validate(next));
  };

  const onYaml = (text: string) => {
    setYamlText(text);
    const parsed = parseYaml(text);
    if (parsed.workflow) setDraft(parsed.workflow);
    setProblem(parsed.error);
  };

  const flash = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice(undefined), 4000);
  };

  const save = async () => {
    if (!selected) return;
    try {
      await api.saveWorkflow(selected, yamlText);
      await loadFiles();
      flash('ok', `Saved .claude/workflows/${selected}.yaml and regenerated /${selected}`);
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  const revert = () => {
    if (!file) return;
    setYamlText(file.yaml);
    setDraft(file.workflow);
    setProblem(file.error);
  };

  const remove = async () => {
    if (!selected || !window.confirm(`Delete workflow "${selected}" and its /${selected} command?`)) return;
    try {
      await api.deleteWorkflow(selected);
      const list = await loadFiles();
      setSelected(list[0]?.name);
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  const create = async () => {
    const name = newName.trim().toLowerCase().replace(/\s+/g, '-');
    if (!name) return;
    try {
      await api.createWorkflow(name);
      await loadFiles();
      setNewName('');
      setSelected(name);
      setTab('steps');
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  const setSteps = (steps: Step[]) => draft && updateDraft({ ...draft, steps });
  const changeStep = (i: number, next: Step) => {
    if (!draft) return;
    const oldId = draft.steps[i].id;
    let steps = draft.steps.map((s, j) => (j === i ? next : s));
    if (next.id !== oldId) {
      // Keep loopTo / inputs references pointing at the renamed step.
      steps = steps.map((s) =>
        s.type === 'approve' ? s : { ...s, loopTo: s.loopTo === oldId ? next.id : s.loopTo, inputs: s.inputs?.map((x) => (x === oldId ? next.id : x)) },
      );
    }
    setSteps(steps);
  };
  const moveStep = (i: number, dir: -1 | 1) => {
    if (!draft) return;
    const steps = [...draft.steps];
    [steps[i], steps[i + dir]] = [steps[i + dir], steps[i]];
    setSteps(steps);
  };
  const addStep = (type: 'agent' | 'approve') => {
    if (!draft) return;
    const ids = new Set(draft.steps.map((s) => s.id));
    let n = draft.steps.length + 1;
    while (ids.has(`step-${n}`)) n++;
    const step: Step = type === 'approve' ? { id: `approve-${n}`, type, message: '' } : { id: `step-${n}`, type, agent: agents[0]?.name ?? 'implementer' };
    setSteps([...draft.steps, step]);
  };

  const showingRun = tab === 'runs' && run && run.workflow === selected;
  const diagramSteps = showingRun ? run.definition.steps : draft?.steps ?? [];

  return (
    <div className="flex h-full">
      {/* Sidebar: what you can start, then what's happening. */}
      <aside className="flex w-[300px] shrink-0 flex-col border-r border-line bg-paper">
        <section aria-labelledby="workflows-heading" className="flex max-h-[45vh] min-h-0 shrink-0 flex-col px-3 pb-2 pt-4">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <h1 id="workflows-heading" className="text-[15px] font-semibold text-ink">Workflows</h1>
            <button
              className="icon-btn h-7 w-7"
              title="New workflow"
              aria-label="New workflow"
              aria-expanded={creating}
              onClick={() => setCreating((c) => !c)}
            >
              {creating ? <X size={14} /> : <Plus size={14} />}
            </button>
          </div>
          {creating && (
            <form
              className="mb-2 flex gap-1.5 px-1"
              onSubmit={(e) => {
                e.preventDefault();
                void create().then(() => setCreating(false));
              }}
            >
              <label htmlFor="new-workflow" className="sr-only">New workflow name</label>
              <input
                id="new-workflow"
                autoFocus
                className="field min-w-0 flex-1 py-1 font-mono text-[12.5px]"
                placeholder="name, e.g. data-migration"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setCreating(false)}
              />
              <button type="submit" className="btn-primary py-1" disabled={!newName.trim()}>Create</button>
            </form>
          )}
          <nav aria-label="Workflows" className="scroll-area -mr-2 min-h-0 pr-0.5">
            {WORKFLOW_GROUPS.map(({ title, names }) => {
              const group = files.filter((f) => (names ? names.includes(f.name) : !GROUPED.has(f.name)));
              if (!group.length) return null;
              return (
                <div key={title} className="border-t border-line/80 py-1.5 first:border-t-0 first:pt-0">
                  <h2 className="px-2.5 pb-0.5 pt-1 text-[12px] font-medium text-ink-faint">{title}</h2>
                  <ul>
                    {group.map((f) => {
                        const on = f.name === selected;
                        const mine = allRuns.filter((r) => r.workflow === f.name);
                        const waiting = mine.filter((r) => r.status.startsWith('awaiting')).length;
                        const running = mine.filter((r) => r.status === 'running').length;
                        return (
                          <li key={f.name}>
                            <button
                              onClick={() => select(f.name)}
                              aria-current={on ? 'page' : undefined}
                              title={f.workflow?.description || undefined}
                          className={`w-full rounded-r-md border-l-[3px] px-2.5 py-1.5 text-left transition-colors ${on ? 'border-l-accent bg-paper-selected' : 'border-l-transparent hover:bg-paper-sunk'}`}
                            >
                              <span className="flex items-center gap-2">
                                <span className={`truncate font-mono text-[13.5px] text-ink ${on ? 'font-semibold' : ''}`}>{f.name}</span>
                                <span className="ml-auto flex shrink-0 items-center gap-2">
                                  {waiting > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-violet-700" title={`${waiting} waiting for you`}>
                                      <span aria-hidden className="h-2 w-2 rounded-full bg-violet-500" />
                                      {waiting}
                                      <span className="sr-only"> waiting for you</span>
                                    </span>
                                  )}
                                  {running > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[11.5px] text-accent" title={`${running} running`}>
                                      <span aria-hidden className="pulse-dot h-2 w-2 rounded-full bg-accent" />
                                      {running}
                                      <span className="sr-only"> running</span>
                                    </span>
                                  )}
                                </span>
                              </span>
                              {!f.workflow ? (
                                <span className="mt-0.5 block truncate text-[11.5px] text-red-600">invalid: {f.error?.split('\n')[0]}</span>
                              ) : on ? (
                                <span className="mt-1 block text-[12px] leading-snug text-ink-soft">{stepSummary(f.workflow)}</span>
                              ) : null}
                            </button>
                          </li>
                        );
                    })}
                  </ul>
                </div>
              );
            })}
            {files.length === 0 && <p className="px-1 py-4 text-[13px] text-ink-faint">No workflows yet. Use + to create one.</p>}
          </nav>
        </section>
        <div className="scroll-area min-h-[30vh] flex-1 border-t border-line">
          <Inbox onOpen={openRun} openRunId={runId} onRuns={setAllRuns} />
        </div>
      </aside>

      {/* Main */}
      <main className="min-w-0 flex-1 overflow-y-auto">
        {selected && file ? (
          <div className={showingRun ? 'mx-auto flex h-full max-w-[1600px] flex-col gap-2 px-6 py-3' : 'mx-auto max-w-[1400px] space-y-5 px-7 py-6'}>
            {!showingRun && <header className="flex items-start gap-4">
              <div className="min-w-0 flex-1 space-y-3">
                <h2 className="font-mono text-[24px] font-bold leading-tight text-ink">{selected}</h2>
                <input
                  className="field w-full max-w-[1080px] text-[13.5px]"
                  placeholder="What this workflow is for"
                  value={draft?.description ?? ''}
                  disabled={!draft}
                  onChange={(e) => draft && updateDraft({ ...draft, description: e.target.value })}
                />
              </div>
              <div className="flex shrink-0 items-center gap-2 pt-1">
                <button className={dirty && !problem ? 'btn-primary' : 'btn-muted'} disabled={!dirty || Boolean(problem)} onClick={save} title={problem ? 'Fix the errors first' : undefined}>
                  <Save size={14} /> Save
                </button>
                <button className="icon-btn" disabled={!dirty} onClick={revert} title="Revert to saved" aria-label="Revert"><RotateCcw size={15} /></button>
                <button className="icon-btn hover:text-red-600" onClick={remove} title="Delete workflow" aria-label="Delete"><Trash2 size={15} /></button>
              </div>
            </header>}

            {notice && (
              <div className={`rounded-lg border px-3 py-2 text-[13px] ${notice.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{notice.text}</div>
            )}

            {diagramSteps.length > 0 && !showingRun && (
              <FlowDiagram
                steps={diagramSteps}
                onSelect={(id) => {
                  if (tab === 'steps') document.getElementById(`step-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
              />
            )}

            <div className="flex items-end gap-1 border-b border-line">
              {showingRun && <h2 className="mr-4 pb-1.5 font-mono text-[17px] font-bold leading-tight text-ink">{selected}</h2>}
              {(['steps', 'yaml', 'runs'] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`-mb-px border-b-2 px-3 py-2 text-[13.5px] transition-colors ${tab === t ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-soft hover:text-ink'}`}
                >
                  {t === 'steps' ? 'Steps' : t === 'yaml' ? 'YAML' : `Runs${runs.length ? ` (${runs.length})` : ''}`}
                </button>
              ))}
            </div>

            {problem && tab !== 'runs' && (
              <pre className="whitespace-pre-wrap rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-mono text-[12px] text-red-700">{problem}</pre>
            )}

            {tab === 'steps' && draft && (
              <div className="space-y-3">
                <p className="text-[13px] text-ink-soft">
                  {commonTools.length ? (
                    <>Every agent here can use {commonTools.map((t, i) => <span key={t}><span className="font-mono text-ink">{t}</span>{i < commonTools.length - 1 ? ', ' : ''}</span>)}. Each step shows what its agent adds.</>
                  ) : (
                    'Each step shows the tools, MCP servers and skills its agent can use.'
                  )}
                  {draft.readOnly && <span className="ml-2 rounded bg-paper-sunk px-1.5 py-0.5 text-[12px]">read-only workflow · no worktree</span>}
                  {draft.inPlace && <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[12px] text-emerald-800">runs in your checkout · uncommitted changes included</span>}
                </p>
                {draft.steps.map((step, i) => (
                  <div key={i} id={`step-${step.id}`}>
                    <StepCard
                      step={step}
                      index={i}
                      steps={draft.steps}
                      agents={agents}
                      skills={skills}
                      commonTools={commonTools}
                      readOnlyWorkflow={Boolean(draft.readOnly)}
                      planId={draft.plan}
                      onSetAgentModel={async (name, model) => {
                        try {
                          await api.setAgentModel(name, model ?? null, repoId);
                          const a = await api.agents(repoId);
                          setAgents(a.agents);
                          flash('ok', `${name} now defaults to ${model ?? 'the Claude Code default model'} in every workflow`);
                        } catch (e) {
                          flash('err', (e as Error).message);
                        }
                      }}
                      onChange={(next) => changeStep(i, next)}
                      onMove={(dir) => moveStep(i, dir)}
                      onDelete={() => setSteps(draft.steps.filter((_, j) => j !== i))}
                    />
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <button className="btn-ghost" onClick={() => addStep('agent')}><Bot size={14} /> Add agent step</button>
                  <button className="btn-ghost" onClick={() => addStep('approve')}><UserCheck size={14} /> Add approval</button>
                </div>
              </div>
            )}

            {tab === 'yaml' && (
              <textarea
                className="field min-h-[560px] w-full resize-y font-mono text-[12.5px] leading-relaxed"
                spellCheck={false}
                value={yamlText}
                onChange={(e) => onYaml(e.target.value)}
              />
            )}

            {/* Stays mounted while hidden so a half-written task survives switching tabs. */}
            <div hidden={tab !== 'runs'} className={showingRun ? 'min-h-0 flex-1' : undefined}>
              <RunPanel
                repo={repo}
                repos={repos}
                onSelectRepo={setRepoId}
                onReposChanged={loadRepos}
                workflow={selected}
                inPlace={Boolean(file.workflow?.inPlace)}
                dirty={dirty}
                runs={runs}
                run={run}
                logs={logs}
                selectedStep={selectedStep}
                onSelectRun={(id) => { setRunId(id); setSelectedStep(undefined); }}
                onSelectStep={setSelectedStep}
                onRunsChanged={loadRuns}
                onPickWorkflow={(name) => {
                  setSelected(name);
                  setRunId(undefined);
                }}
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-[13px] text-ink-faint">{notice?.text ?? 'Select a workflow'}</div>
        )}
      </main>
    </div>
  );
}
