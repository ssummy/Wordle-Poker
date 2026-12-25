import { useState, memo } from 'react';

/**
 * Collapsible list of the node's remaining candidate words. The box scrolls, and the user can
 * drag its bottom-right corner to make it taller. Words render only while the list is open.
 */
export const RemainingWords = memo(function RemainingWords({ words }: { words: readonly string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="remaining-words"
      style={{ marginTop: 6 }}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        Remaining words ({words.length})
      </summary>
      {open && (
        <div
          role="list"
          aria-label="Remaining words"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(52px, 1fr))',
            gap: '2px 6px',
            height: 120,
            minHeight: 60,
            maxHeight: '80vh',
            overflow: 'auto',
            resize: 'vertical',
            alignContent: 'start',
            border: '1px solid var(--border, #888)',
            borderRadius: 4,
            padding: 4,
            fontFamily: 'monospace',
            textTransform: 'uppercase',
          }}
        >
          {words.map((w) => (
            <span key={w} role="listitem">
              {w}
            </span>
          ))}
        </div>
      )}
    </details>
  );
});
