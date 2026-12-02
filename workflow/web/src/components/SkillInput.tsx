import { X } from 'lucide-react';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import type { SkillInfo } from '../../../shared/schema';
import { SkillMenu, matchSkills } from './SkillTextarea';

interface Props {
  value: string[];
  onChange: (value: string[]) => void;
  skills: SkillInfo[];
}

/**
 * A step's skill list: picked skills as removable chips, plus a field that
 * suggests skills as you type. Enter/Tab picks the highlighted one, a comma
 * adds what you typed as is, Backspace on an empty field removes the last.
 */
export function SkillInput({ value, onChange, skills }: Props) {
  const menuId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => (open ? matchSkills(skills, text.trim(), value) : []), [open, skills, text, value]);
  const known = new Map(skills.map((s) => [s.name, s]));

  const add = (name: string) => {
    const n = name.trim().replace(/^\//, '');
    if (n && !value.includes(n)) onChange([...value, n]);
    setText('');
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && matches.length) {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === 'Enter' || (e.key === 'Tab' && text.trim())) {
      e.preventDefault();
      add(matches[active]?.name ?? text);
    } else if (e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative min-w-[16rem] flex-1">
      <div className="field flex flex-wrap items-center gap-1.5 py-1 focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/15">
        {value.map((name) => {
          const info = known.get(name);
          return (
            <span
              key={name}
              className={`chip gap-1 ${info || !skills.length ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}
              title={info?.description ?? (skills.length ? "Not a skill in this repo, ~/.claude/skills or the starter set" : undefined)}
            >
              {name}
              {info || !skills.length ? '' : '?'}
              <button type="button" className="rounded hover:opacity-70" onClick={() => onChange(value.filter((k) => k !== name))} aria-label={`Remove ${name}`}>
                <X size={11} />
              </button>
            </span>
          );
        })}
        <input
          className="min-w-[8rem] flex-1 bg-transparent font-mono outline-none"
          placeholder={value.length ? '' : 'Type to find a skill, e.g. generate-commit-message'}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            if (text.trim()) add(text);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls={menuId}
          aria-autocomplete="list"
        />
      </div>
      {matches.length > 0 && <SkillMenu id={menuId} matches={matches} active={active} onPick={add} onHover={setActive} />}
    </div>
  );
}
