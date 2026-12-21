import { useMemo } from 'react';
import {
  addBranch,
  addEliminated,
  addTree,
  applyAdvanced,
  removeEliminated,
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
  onChange: (forest: Forest) => void;
  /** Guesses made on the Board so far, used to initialize new Trees (Req 5.3). */
  boardGuesses: readonly BoardGuess[];
}

/** Panel to the right of the Board holding all Trees. */
export function PracticeHUD({ dictionary, allowed, forest, onChange, boardGuesses }: PracticeHUDProps) {
  const actions = useMemo<NodeActions>(
    () => ({
      prefillWord: boardGuesses.length > 0 ? boardGuesses[boardGuesses.length - 1].word : null,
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
      applyAdvanced: (id, entries, eliminated, added) => {
        const r = applyAdvanced(dictionary, forest, id, entries, eliminated, added);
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
      <button type="button" onClick={() => onChange(addTree(dictionary, forest, boardGuesses))}>
        New Scenario?
      </button>
    </aside>
  );
}
