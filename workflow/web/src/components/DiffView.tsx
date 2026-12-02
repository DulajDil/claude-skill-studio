import { ChevronDown, ChevronRight, Loader2, RotateCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, type RunDiff } from '../api';

interface FileDiff {
  path: string;
  added: number;
  removed: number;
  lines: string[];
}

function splitFiles(patch: string): FileDiff[] {
  const files: FileDiff[] = [];
  for (const chunk of patch.split(/^(?=diff --git )/m)) {
    if (!chunk.startsWith('diff --git ')) continue;
    const lines = chunk.replace(/\n$/, '').split('\n');
    const header = lines[0].match(/^diff --git a\/(.+?) b\/(.+)$/);
    const path = header?.[2] ?? lines[0].slice(11);
    const body = lines.slice(lines.findIndex((l) => l.startsWith('@@')));
    files.push({
      path,
      added: body.filter((l) => l.startsWith('+') && !l.startsWith('+++')).length,
      removed: body.filter((l) => l.startsWith('-') && !l.startsWith('---')).length,
      lines: body[0]?.startsWith('@@') ? body : lines.slice(1),
    });
  }
  return files;
}

const LINE_STYLE = (l: string) =>
  l.startsWith('@@') ? 'bg-sky-50 text-sky-800' : l.startsWith('+') ? 'bg-emerald-50 text-emerald-900' : l.startsWith('-') ? 'bg-red-50 text-red-900' : 'text-ink-soft';

/** The run's change set: everything on the work branch since its base, uncommitted and new files included. */
export function DiffView({ runId, version }: { runId: string; version?: string }) {
  const [diff, setDiff] = useState<RunDiff>();
  const [error, setError] = useState<string>();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setError(undefined);
    api.diff(runId).then(setDiff).catch((e: Error) => setError(e.message));
  }, [runId, version, reload]);

  const files = useMemo(() => (diff ? splitFiles(diff.patch) : []), [diff]);
  useEffect(() => {
    setOpen(new Set(files.length <= 3 ? files.map((f) => f.path) : []));
  }, [files]);

  if (error) return <p className="rounded-lg border border-line bg-white px-4 py-3 text-[12.5px] text-red-600">Couldn't load the changes: {error}</p>;
  if (!diff) return <p className="flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-3 text-[12.5px] text-ink-faint"><Loader2 size={13} className="animate-spin" /> Reading the changes…</p>;

  const toggle = (p: string) => setOpen((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const added = files.reduce((n, f) => n + f.added, 0);
  const removed = files.reduce((n, f) => n + f.removed, 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-white">
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-3 py-2 text-[12px] text-ink-soft">
        <span>{files.length} file{files.length === 1 ? '' : 's'} vs <span className="font-mono">{diff.base}</span></span>
        <span className="font-mono text-emerald-700">+{added}</span>
        <span className="font-mono text-red-700">−{removed}</span>
        {diff.truncated && <span className="text-amber-700">large diff: cut short</span>}
        <button className="ml-auto rounded p-1 hover:bg-paper-sunk" onClick={() => setReload((n) => n + 1)} title="Reload the changes" aria-label="Reload the changes"><RotateCw size={12} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {files.length === 0 && <p className="px-4 py-3 text-[12.5px] text-ink-faint">No changes yet.</p>}
        {files.map((f) => (
          <div key={f.path} className="border-b border-line last:border-b-0">
            <button className="sticky top-0 flex w-full items-center gap-2 bg-paper-raised px-3 py-1.5 text-left font-mono text-[12px] hover:bg-paper" onClick={() => toggle(f.path)} aria-expanded={open.has(f.path)}>
              {open.has(f.path) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <span className="min-w-0 flex-1 truncate text-ink">{f.path}</span>
              <span className="text-emerald-700">+{f.added}</span>
              <span className="text-red-700">−{f.removed}</span>
            </button>
            {open.has(f.path) && (
              <pre className="whitespace-pre-wrap font-mono text-[11.5px] leading-[1.55] [overflow-wrap:anywhere]">
                {f.lines.map((l, i) => (
                  <div key={i} className={`px-3 ${LINE_STYLE(l)}`}>{l || ' '}</div>
                ))}
              </pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
