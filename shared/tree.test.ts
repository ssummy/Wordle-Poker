import { describe, expect, it } from 'vitest';
import { addBoardGuessToAll, addBranch, addTree, findNode, setNodeWord } from './tree';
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