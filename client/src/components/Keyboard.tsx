import { useEffect, useRef } from 'react';
import type { Color } from '@wordle/shared';

const LAYOUT = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

const RANK: Record<Color, number> = { grey: 0, yellow: 1, green: 2 };

/** Best known color per letter across guesses (green > yellow > grey). */
export function letterStatuses(
  guesses: readonly { word: string; pattern: readonly Color[] }[],
): Record<string, Color> {
  const out: Record<string, Color> = {};
  for (const g of guesses) {
    for (let i = 0; i < g.word.length; i++) {
      const ch = g.word[i];
      const c = g.pattern[i];
      if (out[ch] === undefined || RANK[c] > RANK[out[ch]]) out[ch] = c;
    }
  }
  return out;
}

export interface KeyboardProps {
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  /** Letter colors to show on keys. */
  statuses?: Record<string, Color>;
  /** Ignore all input (e.g. board complete). */
  disabled?: boolean;
  /** Listen to the physical keyboard. Default true. Req 2.7. */
  physical?: boolean;
}

const keyBg = (c: Color | undefined) =>
  c === 'green' ? '#538d4e' : c === 'yellow' ? '#b59f3b' : c === 'grey' ? '#3a3a3c' : '#818384';

/** On-screen keyboard plus physical keyboard handling. Req 2.1, 2.7. */
export function Keyboard({ onLetter, onEnter, onBackspace, statuses = {}, disabled = false, physical = true }: KeyboardProps) {
  // Keep latest handlers so the window listener is registered once.
  const handlers = useRef({ onLetter, onEnter, onBackspace, disabled });
  handlers.current = { onLetter, onEnter, onBackspace, disabled };

  useEffect(() => {
    if (!physical) return;
    const listener = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const h = handlers.current;
      if (h.disabled) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === 'Enter') {
        // Avoid double submit when a key button has focus.
        if (target && target.tagName === 'BUTTON') return;
        e.preventDefault();
        h.onEnter();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        h.onBackspace();
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        h.onLetter(e.key.toLowerCase());
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [physical]);

  const btn = (label: string, onClick: () => void, key: string, bg: string, wide = false) => (
    <button
      key={key}
      type="button"
      className="key"
      data-key={key}
      disabled={disabled}
      onClick={onClick}
      style={{
        minWidth: wide ? 64 : 36,
        height: 52,
        border: 'none',
        borderRadius: 4,
        background: bg,
        color: '#fff',
        fontWeight: 700,
        textTransform: 'uppercase',
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="keyboard" aria-label="On-screen keyboard" style={{ display: 'grid', gap: 6, justifyItems: 'center' }}>
      {LAYOUT.map((row, i) => (
        <div key={row} style={{ display: 'flex', gap: 4 }}>
          {i === 2 && btn('Enter', onEnter, 'Enter', '#818384', true)}
          {[...row].map((ch) => btn(ch, () => onLetter(ch), ch, keyBg(statuses[ch])))}
          {i === 2 && btn('⌫', onBackspace, 'Backspace', '#818384', true)}
        </div>
      ))}
    </div>
  );
}
