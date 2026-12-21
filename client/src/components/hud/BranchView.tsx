import { useState } from 'react';
import { pies, type AdvancedEntry, type BoardGuess, type Color, type Pattern, type TreeNode } from '@wordle/shared';
import { LetterPie } from './LetterPie';
import { EliminationList } from './EliminationList';
import { AdvancedDialog } from './AdvancedDialog';
import { RemainingWords } from './RemainingWords';

export interface NodeActions {
  /** Each returns an error message or null on success. */
  setWord: (id: string, word: string) => string | null;
  addBranch: (id: string, pattern: Pattern) => string | null;
  remove: (id: string) => void;
  addEliminated: (id: string, text: string) => string | null;
  removeEliminated: (id: string, letter: string) => void;
  /** True when the text is a word the game accepts as a guess. */
  isValidWord: (word: string) => boolean;
  /** Latest word typed on the big board, used to pre-fill a scenario's word box. */
  prefillWord: string | null;
  applyAdvanced: (id: string, entries: AdvancedEntry[], eliminated?: string[], addedColored?: BoardGuess[]) => string | null;
}

export interface NodeViewProps {
  node: TreeNode;
  actions: NodeActions;
  kind: 'tree' | 'branch';
  /** Zero-based position of a root Scenario in the forest. */
  index?: number;
}

const NEXT: Record<Color, Color> = { grey: 'yellow', yellow: 'green', green: 'grey' };
const GREEN_BTN = { background: '#538d4e', color: '#fff', border: '1px solid #538d4e' } as const;
const SPOTLIGHT = {
  border: '1px solid #538d4e',
  boxShadow: '0 0 0 3px rgba(83,141,78,0.55), 0 0 12px 3px rgba(83,141,78,0.8)',
} as const;
const BG: Record<Color, string> = { grey: '#787c7e', yellow: '#c9b458', green: '#6aaa64' };

function entriesOf(node: TreeNode): AdvancedEntry[] {
  const out: AdvancedEntry[] = [];
  node.constraints.known.forEach((l, position) => {
    if (l) out.push({ letter: l, position, mode: 'known' });
  });
  for (const p of node.constraints.presentNotAt) out.push({ ...p, mode: 'presentNotAt' });
  return out;
}

/**
 * One Tree or Branch: word entry, Letter_Pies, Candidate_Set size, Elimination_List, and
 * child Branches shown alongside (Req 4.1, 4.6, 5.5, 5.6, 5.8, 6.1, 7.2).
 */
export function NodeView({ node, actions, kind, index = 0 }: NodeViewProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [branchPattern, setBranchPattern] = useState<Pattern>(['grey', 'grey', 'grey', 'grey', 'grey']);
  const [picking, setPicking] = useState(false);
  // Once clicked, Next Guess! stays grey for the rest of this node's life.
  const [nextClicked, setNextClicked] = useState(false);

  // A scenario's word box starts with the latest board guess until the player types something else.
  const prefill = kind === 'tree' && node.word === null ? actions.prefillWord : null;
  const text = typed ?? prefill ?? '';

  // Spotlight the word box on a node that still needs its word, until a valid word is typed.
  const spotlight = node.word === null && !actions.isValidWord(text);
  const count = node.candidateSet.length;
  const wordPies = node.word ? pies(node.word, node.candidateSet) : null;

  const submitWord = () => {
    const err = actions.setWord(node.id, text);
    setError(err);
    if (!err) setTyped('');
  };

  return (
    <div className={`hud-node hud-${kind}`} style={{ border: '1px solid #ccc', borderRadius: 6, padding: 8, margin: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <strong>{kind === 'tree' ? 'Scenario #' + (index + 1) : 'Branch'}</strong>
        <span className="candidate-count" aria-label="Candidate set size">
          {count} {count === 1 ? 'word' : 'words'}
        </span>
        <button type="button" aria-label={`Remove ${kind}`} onClick={() => actions.remove(node.id)}>
          Remove
        </button>
      </div>

      <div style={{ display: 'flex', gap: 4, margin: '6px 0' }}>
        <input
          type="text"
          maxLength={5}
          aria-label="Word"
          placeholder={node.word ?? 'word'}
          value={text}
          onChange={(e) => setTyped(e.target.value.toLowerCase().replace(/[^a-z]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submitWord();
            }
          }}
          style={spotlight ? { width: 80, ...SPOTLIGHT } : { width: 80 }}
        />
        <button type="button" onClick={submitWord} style={actions.isValidWord(text) ? GREEN_BTN : undefined}>
          Set word
        </button>
      </div>
      {error && (
        <div role="alert" className="hud-error">
          {error}
        </div>
      )}

      {node.word &&
        (count === 0 ? (
          <div role="status" className="no-remaining">
            No remaining words
          </div>
        ) : (
          <div className="pie-row" style={{ display: 'flex', gap: 4 }}>
            {wordPies?.map((p, i) => <LetterPie key={i} letter={node.word![i]} pie={p} />)}
          </div>
        ))}
      {!node.word && count === 0 && (
        <div role="status" className="no-remaining">
          No remaining words
        </div>
      )}

      <RemainingWords words={node.candidateSet} />

      <EliminationList
        eliminated={node.constraints.eliminated}
        onAdd={(t) => actions.addEliminated(node.id, t)}
        onRemove={(l) => actions.removeEliminated(node.id, l)}
        onAdvanced={() => setShowAdvanced(true)}
      />

      {node.word && (
        <div style={{ marginTop: 6 }}>
          <button
            type="button"
            onClick={() => {
              // Pre-color the tiles from what Set word filled in; unknown letters start grey.
              if (node.auto) setBranchPattern(node.auto.colors.map((c) => c ?? 'grey') as Pattern);
              setPicking(true);
              setNextClicked(true);
            }}
            // Green until it has been clicked, then grey like the other buttons.
            style={nextClicked ? undefined : GREEN_BTN}
          >
            Next Guess!
          </button>
          {picking && (
            <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 6 }}>
              {branchPattern.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Tile ${i + 1} ${c}`}
                  onClick={() => {
                    const next = [...branchPattern] as Pattern;
                    next[i] = NEXT[c];
                    setBranchPattern(next);
                  }}
                  style={{ background: BG[c], color: '#fff', width: 28, height: 28 }}
                >
                  {node.word![i].toUpperCase()}
                </button>
              ))}
              <button
                type="button"
                style={GREEN_BTN}
                onClick={() => {
                  setError(actions.addBranch(node.id, branchPattern));
                  setPicking(false);
                  setBranchPattern(['grey', 'grey', 'grey', 'grey', 'grey']);
                }}
              >
                Next!
              </button>
              <button
                type="button"
                onClick={() => {
                  setPicking(false);
                  setNextClicked(false); // Cancel puts Next Guess! back to green
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {showAdvanced && (
        <AdvancedDialog
          initial={entriesOf(node)}
          guessed={node.auto ? [{ word: node.auto.word, pattern: node.auto.colors }] : []}
          colored={node.colored}
          eliminated={node.constraints.eliminated}
          onCancel={() => setShowAdvanced(false)}
          onConfirm={(entries, elim, added) => {
            const err = actions.applyAdvanced(node.id, entries, elim, added);
            if (!err) setShowAdvanced(false);
            return err;
          }}
        />
      )}

      {node.branches.length > 0 && (
        <div className="hud-branches" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {node.branches.map((b) => (
            <BranchView key={b.id} node={b} actions={actions} />
          ))}
        </div>
      )}
    </div>
  );
}

/** A Branch displayed alongside its parent with its own Candidate_Set and pies (Req 5.5). */
export function BranchView({ node, actions }: { node: TreeNode; actions: NodeActions }) {
  return <NodeView node={node} actions={actions} kind="branch" />;
}
