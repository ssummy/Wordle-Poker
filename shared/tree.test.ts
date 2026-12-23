import { describe, expect, it } from 'vitest';
import { addBoardGuessToAll, addBranch, addTree, applyClues, clueRows, cluesFromRows, findNode, newClues, resetNode, setNodeWord } from './tree';
import { feedback } from './feedback';

const dict = ['crane', 'slate', 'adieu', 'mound', 'pious', 'trace', 'brave'];
const guess = (word: string, secret: string) => ({ word, pattern: feedback(word, secret) });

describe('Set word autofill', () => {
  it('shows no eliminated letters until Set word, then pulls them from the board guess', () => {
    let forest = addTree(dict, [], [guess('mound', 'trace')], 't1');
    expect(findNode(forest, 't1')!.constraints.eliminated.size).toBe(0);
    forest = addBoardGuessToAll(dict, forest, guess('pious', 'trace'));
    expect(findNode(forest, 't1')!.constraints.eliminated.size).toBe(0);
    const r = setNodeWord(dict, forest, 't1', 'pious');
    if (!r.ok) throw new Error(r.error.message);
    const node = findNode(r.value, 't1')!;
    expect([...node.constraints.eliminated].sort()).toEqual(['i', 'o', 'p', 's', 'u']);
    expect(node.auto?.colors).toEqual(feedback('pious', 'trace'));
  });

  it('builds the info from the replacement word when it differs from the board guess', () => {
    const forest = addTree(dict, [], [guess('mound', 'trace')], 't1');
    let r = setNodeWord(dict, forest, 't1', 'mound');
    if (!r.ok) throw new Error(r.error.message);
    r = setNodeWord(dict, r.value, 't1', 'crane');
    if (!r.ok) throw new Error(r.error.message);
    const node = findNode(r.value, 't1')!;
    // Letters from the old word are gone; letters of the new word the board says nothing about stay unknown.
    expect(node.constraints.eliminated.has('m')).toBe(false);
    expect(node.constraints.eliminated.has('n')).toBe(true); // N was grey on the board
    expect(node.auto?.colors).toEqual([null, null, null, 'grey', null]);
    expect(node.auto?.word).toBe('crane');
  });

  it('pre-colors a branch from hand-picked colors and keeps its own eliminated letters', () => {
    const forest = addTree(dict, [], [], 't1');
    const r = setNodeWord(dict, forest, 't1', 'crane');
    if (!r.ok) throw new Error(r.error.message);
    const b = addBranch(dict, r.value, 't1', ['grey', 'grey', 'grey', 'grey', 'grey'], 'b1');
    if (!b.ok) throw new Error(b.error.message);
    expect(findNode(b.value, 'b1')!.constraints.eliminated.has('c')).toBe(true);
  });
});
describe('clues from other Players\' visible tiles', () => {
  const tile = (letter: string | null, color: 'green' | 'yellow' | 'grey') => ({ letter, color });

  it('turns visible tiles into known, present-not-at and eliminated facts, ignoring hidden letters', () => {
    const clues = cluesFromRows([
      [tile('s', 'grey'), tile(null, 'green'), tile('a', 'yellow'), tile(null, 'grey'), tile('e', 'green')],
    ]);
    expect(clues.known).toEqual([null, null, null, null, 'e']);
    expect(clues.presentNotAt).toEqual([{ letter: 'a', position: 2 }]);
    expect(clues.eliminated).toEqual(['s']);
  });

  it('does not eliminate a letter that is green or yellow elsewhere', () => {
    const clues = cluesFromRows([[tile('e', 'grey'), tile('x', 'grey'), tile('e', 'green'), tile(null, 'grey'), tile(null, 'grey')]]);
    expect(clues.eliminated).toEqual(['x']);
    expect(clues.presentNotAt).toEqual([{ letter: 'e', position: 0 }]);
  });

  it('narrows every scenario and only applies what is new', () => {
    // secret is 'trace'; the other Player's S, E and A are visible
    const forest = addTree(dict, [], [], 't1');
    const before = findNode(forest, 't1')!.candidateSet.length;
    const clues = cluesFromRows([[tile('s', 'grey'), tile('e', 'yellow'), tile(null, 'grey'), tile('a', 'yellow'), tile(null, 'grey')]]);
    const next = applyClues(dict, forest, clues);
    const node = findNode(next, 't1')!;
    expect(node.constraints.eliminated.has('s')).toBe(true);
    expect(node.candidateSet).toContain('trace');
    expect(node.candidateSet).not.toContain('slate');
    expect(node.candidateSet.length).toBeLessThan(before);
    const delta = newClues(clues, cluesFromRows([[tile('s', 'grey'), tile('r', 'green'), tile(null, 'grey'), tile('a', 'yellow'), tile(null, 'grey')]]));
    expect(delta.known).toEqual([null, 'r', null, null, null]);
    expect(delta.eliminated).toEqual([]);
  });

  it('lists only rows that show at least one letter, once each', () => {
    const rows = clueRows([
      [tile(null, 'grey'), tile(null, 'green'), tile(null, 'grey'), tile(null, 'grey'), tile(null, 'grey')],
      [tile('s', 'grey'), tile(null, 'green'), tile(null, 'grey'), tile(null, 'grey'), tile(null, 'grey')],
      [tile('s', 'grey'), tile(null, 'green'), tile(null, 'grey'), tile(null, 'grey'), tile(null, 'grey')],
    ]);
    expect(rows).toEqual([{ word: 's    ', pattern: ['grey', null, null, null, null] }]);
  });
});
describe('resetNode', () => {
  it('returns a scenario to a blank slate with every word possible again', () => {
    const forest = addTree(dict, [], [guess('mound', 'trace')], 't1');
    let r = setNodeWord(dict, forest, 't1', 'mound');
    if (!r.ok) throw new Error(r.error.message);
    const b = addBranch(dict, r.value, 't1', ['grey', 'grey', 'grey', 'grey', 'grey'], 'b1');
    if (!b.ok) throw new Error(b.error.message);
    const cleared = findNode(resetNode(dict, b.value, 't1'), 't1')!;
    expect(cleared.word).toBeNull();
    expect(cleared.branches).toEqual([]);
    expect(cleared.constraints.eliminated.size).toBe(0);
    expect(cleared.constraints.guesses).toEqual([]);
    expect(cleared.auto).toBeUndefined();
    expect(cleared.candidateSet).toEqual(dict);
  });

  it('returns a Branch to how it was when it was created', () => {
    const forest = addTree(dict, [], [], 't1');
    const r = setNodeWord(dict, forest, 't1', 'crane');
    if (!r.ok) throw new Error(r.error.message);
    const b = addBranch(dict, r.value, 't1', ['grey', 'green', 'grey', 'grey', 'green'], 'b1');
    if (!b.ok) throw new Error(b.error.message);
    const w = setNodeWord(dict, b.value, 'b1', 'brave');
    if (!w.ok) throw new Error(w.error.message);
    const back = findNode(resetNode(dict, w.value, 'b1'), 'b1')!;
    expect(back.word).toBeNull();
    // The Branch keeps the hypothetical guess it was created from, but loses what 'brave' filled in.
    expect(back.constraints.guesses.map((g) => g.word)).toEqual(['crane']);
    expect(back.constraints.known).toEqual([null, null, null, null, null]);
    expect(back.colored?.length).toBe(1);
    expect(back.auto).toBeUndefined();
  });
});