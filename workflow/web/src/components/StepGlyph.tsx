import { CheckCheck, CircleCheck, Hand, Lightbulb, PenLine, Search, Square, Terminal } from 'lucide-react';
import type { StepKind, Verb } from './activity';

type Glyph = 'write' | 'scan' | 'think' | 'check' | 'wait' | 'run' | 'done' | 'stopped';

const BY_VERB: Partial<Record<Verb, Glyph>> = {
  writing: 'write',
  reading: 'scan',
  searching: 'scan',
  checking: 'check',
  running: 'run',
  thinking: 'think',
  waiting: 'wait',
  done: 'done',
  stopped: 'stopped',
};

const LOOK: Record<Glyph, { Icon: typeof PenLine; tone: string; anim: string }> = {
  write: { Icon: PenLine, tone: 'bg-accent-soft text-accent', anim: 'glyph-write' },
  scan: { Icon: Search, tone: 'bg-sky-50 text-sky-700', anim: 'glyph-scan' },
  think: { Icon: Lightbulb, tone: 'bg-amber-50 text-amber-700', anim: 'glyph-think' },
  check: { Icon: CheckCheck, tone: 'bg-emerald-50 text-emerald-700', anim: 'glyph-check' },
  wait: { Icon: Hand, tone: 'bg-violet-50 text-violet-700', anim: 'glyph-wait' },
  run: { Icon: Terminal, tone: 'bg-paper-sunk text-ink-soft', anim: 'glyph-run' },
  done: { Icon: CircleCheck, tone: 'bg-emerald-50 text-emerald-700', anim: '' },
  stopped: { Icon: Square, tone: 'bg-paper-sunk text-ink-soft', anim: '' },
};

const KIND_GLYPH: Record<StepKind, Glyph> = { think: 'think', write: 'write', scan: 'scan', check: 'check', wait: 'wait' };

/**
 * A step's icon; it animates only while `active`, showing what the agent is doing right now.
 * `still` keeps the active colour without motion, for secondary places such as the sidebar.
 */
export function StepGlyph({ kind, verb, active = false, still = false, size = 'sm' }: { kind: StepKind; verb?: Verb; active?: boolean; still?: boolean; size?: 'sm' | 'lg' }) {
  const glyph = (active && verb && BY_VERB[verb]) || KIND_GLYPH[kind];
  const { Icon, tone, anim: motion } = LOOK[glyph];
  const anim = still ? '' : motion;
  const box = size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-7 w-7 rounded-lg';
  return (
    <span aria-hidden className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${box} ${active ? tone : 'bg-paper-sunk text-ink-faint'}`}>
      <Icon size={size === 'lg' ? 19 : 14} strokeWidth={2} className={active ? anim : ''} />
      {active && !still && glyph === 'write' && <span className="glyph-ink absolute bottom-[22%] left-[22%] h-[2px] w-[56%] origin-left rounded bg-current opacity-60" />}
    </span>
  );
}
