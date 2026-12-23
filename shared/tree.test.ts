import { describe, expect, it } from 'vitest';
import { addBoardGuessToAll, addBranch, addTree, cluesFromRows, findNode, removeEliminated, resetNode, setFlippedRows, setLetterRows, setNodeWord, syncFlipped } from './tree';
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

  it('treats a lone flipped grey tile as no information, since another copy may be hidden', () => {
    const clues = cluesFromRows([[{ letter: 'e', color: 'grey', partial: true }, tile(null, 'green'), tile(null, 'grey'), tile(null, 'grey'), tile(null, 'grey')]]);
    expect(clues.eliminated).toEqual([]);
    const green = cluesFromRows([[{ letter: 'e', color: 'green', partial: true }, tile(null, 'grey'), tile(null, 'grey'), tile(null, 'grey'), tile(null, 'grey')]]);
    expect(green.known[0]).toBe('e');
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
describe('editable Add letters rows', () => {
  const row = (spec: [string, 'grey' | 'yellow' | 'green'][]) => spec.map(([letter, color]) => ({ letter, color }));
  const base = () => addTree(dict, [], [], 't1');

  it('derives eliminated, known and present letters from the rows and narrows the remaining words', () => {
    const r = setLetterRows(dict, base(), 't1', [
      row([['s', 'grey'], ['r', 'green'], ['', 'grey'], ['a', 'yellow'], ['', 'grey']]),
    ]);
    if (!r.ok) throw new Error(r.error.message);
    const n = findNode(r.value, 't1')!;
    expect(n.constraints.eliminated.has('s')).toBe(true);
    expect(n.constraints.known[1]).toBe('r');
    expect(n.constraints.presentNotAt).toEqual([{ letter: 'a', position: 3 }]);
    expect(n.candidateSet).toContain('trace');
    expect(n.candidateSet).not.toContain('slate');
  });

  it('changing a square undoes what the old letter implied before applying the new one', () => {
    let r = setLetterRows(dict, base(), 't1', [row([['m', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']])]);
    if (!r.ok) throw new Error(r.error.message);
    expect(findNode(r.value, 't1')!.constraints.eliminated.has('m')).toBe(true);
    r = setLetterRows(dict, r.value, 't1', [row([['t', 'green'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']])]);
    if (!r.ok) throw new Error(r.error.message);
    const n = findNode(r.value, 't1')!;
    expect(n.constraints.eliminated.has('m')).toBe(false);
    expect(n.constraints.known[0]).toBe('t');
    expect(n.candidateSet).toEqual(['trace']);
  });

  it('keeps letters eliminated elsewhere when only a row is edited', () => {
    let r = setLetterRows(dict, base(), 't1', [row([['m', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']])]);
    if (!r.ok) throw new Error(r.error.message);
    const typed = removeEliminated(dict, r.value, 't1', 'z'); // unrelated letter, nothing changes
    expect(findNode(typed, 't1')!.constraints.eliminated.has('m')).toBe(true);
  });

  it('restoring an eliminated letter blanks its grey squares and widens the remaining words at once', () => {
    const r = setLetterRows(dict, base(), 't1', [
      row([['m', 'grey'], ['o', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']]),
      row([['m', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']]),
    ]);
    if (!r.ok) throw new Error(r.error.message);
    const before = findNode(r.value, 't1')!;
    expect(before.candidateSet).not.toContain('mound');
    const after = findNode(removeEliminated(dict, r.value, 't1', 'm'), 't1')!;
    expect(after.constraints.eliminated.has('m')).toBe(false);
    expect(after.constraints.eliminated.has('o')).toBe(true);
    expect(after.letters![0][0].letter).toBe('');
    expect(after.letters![1][0].letter).toBe('');
    expect(after.letters![0][1].letter).toBe('o');
    // 'mound' still has an O, so it stays out, but words that only lacked an M come back.
    expect(after.candidateSet.length).toBeGreaterThanOrEqual(before.candidateSet.length);
  });

  it('rejects two different letters fixed at the same position', () => {
    let r = setLetterRows(dict, base(), 't1', [row([['t', 'green'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']])]);
    if (!r.ok) throw new Error(r.error.message);
    const bad = setLetterRows(dict, r.value, 't1', [
      row([['t', 'green'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']]),
      row([['b', 'green'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']]),
    ]);
    expect(bad.ok).toBe(false);
  });

  it('drops rows that have no letters', () => {
    const r = setLetterRows(dict, base(), 't1', [row([['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']])]);
    if (!r.ok) throw new Error(r.error.message);
    expect(findNode(r.value, 't1')!.letters).toEqual([]);
  });
});
describe('editable flipped rows', () => {
  const t = (letter: string | null, color: 'green' | 'yellow' | 'grey', partial?: boolean) => ({ letter, color, partial });
  const src = (key: string, tiles: ReturnType<typeof t>[]) => ({ key, tiles });
  const hidden = t(null, 'grey');
  // other Player's row for secret 'trace': S grey, E yellow (face up), A yellow
  const row1 = src('p2:0', [t('s', 'grey'), t('e', 'yellow'), hidden, t('a', 'yellow'), hidden]);

  it('narrows every scenario from the other Players\' rows and keeps the rows on the node', () => {
    const forest = addTree(dict, [], [], 't1');
    const before = findNode(forest, 't1')!.candidateSet.length;
    const n = findNode(syncFlipped(dict, forest, [row1]), 't1')!;
    expect(n.flipped).toHaveLength(1);
    expect(n.constraints.eliminated.has('s')).toBe(true);
    expect(n.candidateSet).toContain('trace');
    expect(n.candidateSet).not.toContain('slate');
    expect(n.candidateSet.length).toBeLessThan(before);
  });

  it('is repeatable, and ignores rows with no visible letter', () => {
    const forest = addTree(dict, [], [], 't1');
    const hiddenRow = src('p3:0', [hidden, hidden, hidden, hidden, hidden]);
    const once = syncFlipped(dict, forest, [row1, hiddenRow]);
    const twice = syncFlipped(dict, once, [row1, hiddenRow]);
    expect(findNode(twice, 't1')!.candidateSet).toEqual(findNode(once, 't1')!.candidateSet);
    expect(findNode(twice, 't1')!.flipped).toHaveLength(1);
  });

  it('lets the player edit a square, undoing the old meaning, and keeps the edit when more arrives', () => {
    let forest = syncFlipped(dict, addTree(dict, [], [], 't1'), [row1]);
    const rows = findNode(forest, 't1')!.flipped!;
    // change the grey S into a green T at position 1
    const edited = rows.map((r) => ({ ...r, cells: r.cells.map((c, i) => (i === 0 ? { letter: 't', color: 'green' as const, edited: true } : c)) }));
    const r = setFlippedRows(dict, forest, 't1', edited);
    if (!r.ok) throw new Error(r.error.message);
    forest = r.value;
    let n = findNode(forest, 't1')!;
    expect(n.constraints.eliminated.has('s')).toBe(false);
    expect(n.constraints.known[0]).toBe('t');
    // the source row now shows more (a flipped R at position 2); the edited square stays
    const more = src('p2:0', [t('s', 'grey'), t('e', 'yellow'), t('r', 'green', true), t('a', 'yellow'), hidden]);
    forest = syncFlipped(dict, forest, [more]);
    n = findNode(forest, 't1')!;
    expect(n.flipped![0].cells[0]).toMatchObject({ letter: 't', color: 'green', edited: true });
    expect(n.constraints.known[0]).toBe('t');
    expect(n.constraints.known[2]).toBe('r');
    expect(n.constraints.eliminated.has('s')).toBe(false);
  });

  it('restoring an eliminated letter blanks its grey flipped squares so it is not eliminated again', () => {
    let forest = syncFlipped(dict, addTree(dict, [], [], 't1'), [row1]);
    forest = removeEliminated(dict, forest, 't1', 's');
    expect(findNode(forest, 't1')!.constraints.eliminated.has('s')).toBe(false);
    expect(findNode(forest, 't1')!.flipped![0].cells[0]).toMatchObject({ letter: '', edited: true });
    forest = syncFlipped(dict, forest, [row1]);
    expect(findNode(forest, 't1')!.constraints.eliminated.has('s')).toBe(false);
  });

  it('after Reset, old flipped rows stay out but new information still arrives', () => {
    let forest = syncFlipped(dict, addTree(dict, [], [], 't1'), [row1]);
    forest = resetNode(dict, forest, 't1');
    forest = syncFlipped(dict, forest, [row1]);
    expect(findNode(forest, 't1')!.flipped).toEqual([]);
    const more = src('p2:0', [t('s', 'grey'), t('e', 'yellow'), t('r', 'green', true), t('a', 'yellow'), hidden]);
    forest = syncFlipped(dict, forest, [more]);
    expect(findNode(forest, 't1')!.flipped).toHaveLength(1);
  });
});