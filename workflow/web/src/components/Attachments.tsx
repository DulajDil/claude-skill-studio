import { FileText, Loader2, Paperclip, X } from 'lucide-react';
import { useRef, useState, type Dispatch, type DragEvent, type ReactNode, type SetStateAction } from 'react';
import { api, type Attachment } from '../api';

const MAX_BYTES = 50 * 1024 * 1024;

function size(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

/**
 * Files for a run's agents to read. Wraps the task box so files can be dropped on it, with an
 * Attach button as the non-drag way in, and lists what's attached as removable chips.
 */
export function Attachments({ files, onChange, children }: { files: Attachment[]; onChange: Dispatch<SetStateAction<Attachment[]>>; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  const add = async (list: FileList) => {
    setError(undefined);
    const picked = [...list];
    const tooBig = picked.filter((f) => f.size > MAX_BYTES);
    if (tooBig.length) setError(`${tooBig.map((f) => f.name).join(', ')} ${tooBig.length === 1 ? 'is' : 'are'} over 50 MB, so ${tooBig.length === 1 ? "it wasn't" : "they weren't"} attached.`);
    for (const file of picked.filter((f) => f.size <= MAX_BYTES)) {
      setUploading((n) => n + 1);
      try {
        const done = await api.upload(file);
        onChange((prev) => [...prev, done]);
      } catch (e) {
        setError(`Couldn't attach ${file.name}: ${(e as Error).message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  return (
    <div>
      <div
        className={`relative rounded-md transition-shadow ${over ? 'ring-2 ring-accent/50' : ''}`}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(false);
          void add(e.dataTransfer.files);
        }}
      >
        {children}
        {over && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-accent/60 bg-accent-soft/90 text-[13px] font-medium text-accent">
            <Paperclip size={15} /> Drop to attach to this run
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost py-1" onClick={() => input.current?.click()}>
          <Paperclip size={13} /> Attach files
        </button>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void add(e.target.files);
            e.target.value = '';
          }}
        />
        {files.map((f) => (
          <span key={f.path} className="chip gap-1.5 border-line bg-paper text-ink" title={f.path}>
            <FileText size={12} className="shrink-0 text-ink-soft" />
            <span className="max-w-[260px] truncate">{f.name}</span>
            <span className="text-ink-faint">{size(f.size)}</span>
            <button
              type="button"
              className="-mr-0.5 rounded p-0.5 text-ink-faint hover:bg-paper-sunk hover:text-ink"
              aria-label={`Remove ${f.name}`}
              onClick={() => onChange((prev) => prev.filter((p) => p.path !== f.path))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        {uploading > 0 && (
          <span role="status" className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-soft">
            <Loader2 size={13} className="animate-spin" /> Attaching {uploading} file{uploading === 1 ? '' : 's'}…
          </span>
        )}
        {files.length === 0 && uploading === 0 && (
          <span className="text-[12px] text-ink-faint">PDFs, Markdown, CSV, images or code, up to 50 MB each. You can also drop files on the task box.</span>
        )}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12.5px] text-red-600">{error}</p>}
    </div>
  );
}
