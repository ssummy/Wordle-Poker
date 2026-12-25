import { useMemo, memo } from 'react';
import {
  addBranch,
  addEliminated,
  addTree,
  syncFlipped,
  setFlippedRows,
  type SourceRow,
  setLetterRows,
  removeEliminated,
  resetNode,
  removeNode,
  setNodeWord,
  type BoardGuess,
  type Forest,
} from '@wordle/shared';
import { TreeView } from './TreeView';
import type { NodeActions } from './BranchView';

export interface PracticeHUDProps {
  dictionary: string[];
  /** Words accepted for node words; defaults to the dictionary. */
  allowed?: ReadonlySet<string>;
  /** Controlled forest of Trees; the owner (SoloScreen) keeps it in sync with Board guesses. */
  forest: Forest;
  /** Accepts a new forest or an updater, like a React state setter. */
  onChange: (update: Forest | ((f: Forest) => Forest)) => void;
  /** Guesses made on the Board so far, used to initialize new Trees (Req 5.3). */
  boardGuesses: readonly BoardGuess[];
  /** Other Players' rows with their letters masked (Party_Mode). Every Scenario shows them as Flipped Letters. */
  flippedSource?: SourceRow[];
}

/** Panel to the right of the Board holding all Trees. */
export const PracticeHUD = memo(function PracticeHUD({ dictionary, allowed, forest, onChange, boardGuesses, flippedSource }: PracticeHUDProps) {
  const actions = useMemo<NodeActions>(
    () => ({
      setFlippedRows: (id, rows) => {
        const r = setFlippedRows(dictionary, forest, id, rows);
        if (!r.ok) return r.error.message;
        onChange(r.value);
        return null;
      },
      prefillWord: boardGuesses.length > 0 ? boardGuesses[boardGuesses.length - 1].word : null,
      // Sets a word without reporting errors. Used when the player's own board guess arrives.
      autoSetWord: (id, word) =>
        onChange((f) => {
          const r = setNodeWord(dictionary, f, id, word, allowed ?? dictionary);
          return r.ok ? r.value : f;
        }),
      reset: (id) => onChange((f) => resetNode(dictionary, f, id)),
      isValidWord: (word) => word.length === 5 && (allowed ? allowed.has(word) : dictionary.includes(word)),
      setWord: (id, word) => {
        const r = setNodeWord(dictionary, forest, id, word, allowed ?? dictionary);
        if (!r.ok) return r.error.message;
        onChange(r.value);
        return null;
      },
      addBranch: (id, pattern) => {
        const r = addBranch(dictionary, forest, id, pattern);
        if (!r.ok) return r.error.message;
        onChange(r.value);
        return null;
      },
      remove: (id) => onChange(removeNode(forest, id)),
      addEliminated: (id, text) => {
        const r = addEliminated(dictionary, forest, id, text);
        if (!r.ok) return r.error.message;
        onChange(r.value);
        return null;
      },
      removeEliminated: (id, letter) => onChange(removeEliminated(dictionary, forest, id, letter)),
      setLetterRows: (id, rows) => {
        const r = setLetterRows(dictionary, forest, id, rows);
        if (!r.ok) return r.error.message;
        onChange(r.value);
        return null;
      },
    }),
    [dictionary, allowed, forest, onChange, boardGuesses],
  );

  return (
    <aside className="practice-hud" aria-label="Practice HUD" style={{ overflow: 'auto' }}>
      {forest.map((t, i) => (
        <TreeView key={t.id} node={t} actions={actions} index={i} />
      ))}
      <button type="button" onClick={() => {
          const fresh = addTree(dictionary, [], boardGuesses);
          onChange([...forest, ...(flippedSource ? syncFlipped(dictionary, fresh, flippedSource) : fresh)]);
        }}>
        New Scenario?
      </button>
    </aside>
  );
});
