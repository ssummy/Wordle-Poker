// Tree model for the Practice_HUD (Req 5, 6, 7). All operations are pure and immutable:
// they return a new forest and leave unaffected nodes as the same object references.
import type { Color, Constraints, Pattern, Result } from './types';
import { candidates } from './filter';
import { validateGuess } from './validate';

export interface TreeNode {
  id: string;
  word: string | null;
  /** Constraints in force at this node. */
  constraints: Constraints;
  /** Cached; recomputed on edit. */
  candidateSet: string[];
  branches: TreeNode[];
  /** Guesses whose colors the player chose by hand (New Guess?), inherited by sub-branches. */
  colored?: BoardGuess[];
  /** A Branch's constraints at the moment it was created. Reset returns the Branch to this. */
  base?: Constraints;
  /** Rows the player added with Add letters. Each can be edited, and what they imply is re-derived. */
  letters?: LetterRow[];
  /** What the current letter rows added to this node's constraints, so a change can undo it. */
  lettersApplied?: LettersApplied;
  /** Other Players' visible rows as this node sees them. Squares can be edited, and the node re-derives what they imply. */
  flipped?: FlippedRow[];
  /** What the current flipped rows added to this node's constraints, so a change can undo it. */
  flippedApplied?: LettersApplied;
  /** After Reset: rows that were already known then, mapped to how many letters they showed. They stay out. */
  resetSeen?: Record<string, number>;
  /** What Set word filled in from known guesses. null colors mean nothing is known about that letter. */
  auto?: AutoFill;
}

/** One square of an Add letters row. An empty letter is a blank square. */
export interface LetterCell {
  letter: string;
  color: Color;
}
export type LetterRow = LetterCell[];

/** One square of a flipped row. An empty letter is a hidden square. edited squares keep the player's changes. */
export interface FlippedCell {
  letter: string;
  color: Color;
  partial?: boolean;
  edited?: boolean;
}
export interface FlippedRow {
  /** Which Player's row this came from, as playerId:rowIndex. */
  key: string;
  cells: FlippedCell[];
}

export interface LettersApplied {
  eliminated: string[];
  known: (string | null)[];
  presentNotAt: { letter: string; position: number }[];
}

export interface AutoFill {
  word: string;
  colors: (Color | null)[];
  eliminated: string[];
  known: (string | null)[];
  presentNotAt: { letter: string; position: number }[];
}

/** A forest is the list of root Trees shown in the HUD. */
export type Forest = TreeNode[];

export type TreeError = { code: string; message: string };
export type BoardGuess = { word: string; pattern: Pattern };

export type AdvancedEntry = {
  letter: string;
  /** 0-based position */
  position: number;
  /** known: letter is at position. presentNotAt: letter is in the word but not at position. */
  mode: 'known' | 'presentNotAt';
};

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}${idCounter}`;
}

function fail<T>(code: string, message: string): Result<T, TreeError> {
  return { ok: false, error: { code, message } };
}

function cloneConstraints(c: Constraints): Constraints {
  return {
    guesses: c.guesses.map((g) => ({ word: g.word, pattern: [...g.pattern] as Pattern })),
    eliminated: new Set(c.eliminated),
    known: [...c.known],
    presentNotAt: c.presentNotAt.map((p) => ({ ...p })),
  };
}

/**
 * Letters that appear in the guesses and are grey in every occurrence. Req 5.3, 5.4.
 */
export function deriveEliminated(guesses: readonly BoardGuess[]): Set<string> {
  const present = new Set<string>();
  const seen = new Set<string>();
  for (const g of guesses) {
    for (let i = 0; i < 5; i++) {
      const ch = g.word[i];
      seen.add(ch);
      if (g.pattern[i] !== 'grey') present.add(ch);
    }
  }
  const out = new Set<string>();
  for (const ch of seen) if (!present.has(ch)) out.add(ch);
  return out;
}

/** Normalizes free text to the distinct a-z letters it contains, case-folded. Req 6.4, 6.6, 6.7. */
export function normalizeLetters(text: string): string[] {
  const out: string[] = [];
  for (const ch of text.toLowerCase()) {
    if (ch >= 'a' && ch <= 'z' && !out.includes(ch)) out.push(ch);
  }
  return out;
}

/** Number of words in the node's Candidate_Set. Req 5.8. */
export function candidateCount(node: TreeNode): number {
  return node.candidateSet.length;
}

/** What the viewer can tell about the secret word from other Players' visible tiles. */
export interface Clues {
  eliminated: string[];
  known: (string | null)[];
  presentNotAt: { letter: string; position: number }[];
}

type VisibleTile = { letter: string | null; color: Color; partial?: boolean };

/**
 * Turns other Players' masked rows into facts about the shared secret. Only tiles whose letter is
 * visible count. A face-up letter shows at every position holding it, so a grey tile for a letter with
 * no green or yellow tile in its row means the letter is not in the word.
 */
export function cluesFromRows(rows: readonly (readonly VisibleTile[])[]): Clues {
  const known: (string | null)[] = [null, null, null, null, null];
  const present: { letter: string; position: number }[] = [];
  const addPresent = (letter: string, position: number) => {
    if (!present.some((p) => p.letter === letter && p.position === position)) present.push({ letter, position });
  };
  const grey = new Set<string>();
  const live = new Set<string>();
  for (const tiles of rows) {
    const nonGrey = new Map<string, number>();
    for (const t of tiles) if (t.letter && t.color !== 'grey') nonGrey.set(t.letter, (nonGrey.get(t.letter) ?? 0) + 1);
    tiles.forEach((tile, i) => {
      const letter = tile.letter;
      if (!letter) return;
      if (tile.color === 'green') {
        if (known[i] === null) known[i] = letter;
        live.add(letter);
      } else if (tile.color === 'yellow') {
        addPresent(letter, i);
        live.add(letter);
      } else if (tile.partial) {
        // A single flipped tile: other copies of the letter may be hidden, so grey says nothing here.
      } else if ((nonGrey.get(letter) ?? 0) > 0) {
        addPresent(letter, i); // an extra copy: the letter is in the word, just not here
      } else {
        grey.add(letter);
      }
    });
  }
  const eliminated = [...grey].filter((l) => !live.has(l) && !known.includes(l)).sort();
  return { eliminated, known, presentNotAt: present };
}

/** Another Player's masked row, tagged with where it came from. */
export interface SourceRow {
  key: string;
  tiles: readonly VisibleTile[];
}

const visibleLetters = (tiles: readonly { letter: string | null }[]) => tiles.filter((t) => t.letter).length;

/**
 * Brings a node's flipped rows up to date with the other Players' rows. New rows are added, and
 * squares the player has not edited follow the latest tiles. Edited squares are left as they are.
 */
function mergeFlipped(
  existing: readonly FlippedRow[] | undefined,
  source: readonly SourceRow[],
  resetSeen: Record<string, number> | undefined,
): FlippedRow[] {
  const rows: FlippedRow[] = (existing ?? []).map((r) => ({ key: r.key, cells: r.cells.map((c) => ({ ...c })) }));
  for (const s of source) {
    const visible = visibleLetters(s.tiles);
    if (visible === 0) continue;
    const idx = rows.findIndex((r) => r.key === s.key);
    if (idx < 0) {
      if (visible <= (resetSeen?.[s.key] ?? 0)) continue; // dismissed by Reset, nothing new in it
      rows.push({ key: s.key, cells: s.tiles.map((t) => ({ letter: t.letter ?? '', color: t.color, partial: t.partial })) });
    } else {
      rows[idx] = {
        key: s.key,
        cells: rows[idx].cells.map((cell, i) =>
          cell.edited
            ? cell
            : { letter: s.tiles[i]?.letter ?? '', color: s.tiles[i]?.color ?? 'grey', partial: s.tiles[i]?.partial },
        ),
      };
    }
  }
  return rows;
}

/** Undoes what a set of rows added earlier. */
function undoApplied(c: Constraints, prev: LettersApplied | undefined): void {
  if (!prev) return;
  for (const l of prev.eliminated) c.eliminated.delete(l);
  prev.known.forEach((l, i) => {
    if (l && c.known[i] === l) c.known[i] = null;
  });
  c.presentNotAt = c.presentNotAt.filter(
    (p) => !prev.presentNotAt.some((q) => q.letter === p.letter && q.position === p.position),
  );
}

/** Re-derives what the flipped rows add to the constraints `c` (a clone the caller owns). */
function applyFlipped(
  c: Constraints,
  prev: LettersApplied | undefined,
  rows: readonly FlippedRow[],
): { applied: LettersApplied; error: string | null } {
  undoApplied(c, prev);
  const applied: LettersApplied = { eliminated: [], known: [null, null, null, null, null], presentNotAt: [] };
  let error: string | null = null;
  const clues = cluesFromRows(
    rows.map((r) => r.cells.map((cell) => ({ letter: cell.letter || null, color: cell.color, partial: cell.partial }))),
  );
  clues.known.forEach((l, i) => {
    if (!l) return;
    if (c.known[i] !== null && c.known[i] !== l) {
      error = `position ${i + 1} has two different letters`;
      return;
    }
    if (c.known[i] === null) {
      c.known[i] = l;
      applied.known[i] = l;
    }
    c.eliminated.delete(l);
  });
  for (const p of clues.presentNotAt) {
    if (!c.presentNotAt.some((q) => q.letter === p.letter && q.position === p.position)) {
      c.presentNotAt.push({ ...p });
      applied.presentNotAt.push({ ...p });
    }
    c.eliminated.delete(p.letter);
  }
  for (const l of clues.eliminated) {
    if (!c.known.includes(l) && !c.presentNotAt.some((p) => p.letter === l) && !c.eliminated.has(l)) {
      c.eliminated.add(l);
      applied.eliminated.push(l);
    }
  }
  return { applied, error };
}

/**
 * Updates every node's flipped rows from the other Players' rows and recomputes the remaining words.
 * Safe to call again and again: the player's edits to flipped squares are kept.
 */
export function syncFlipped(dictionary: string[], forest: Forest, source: readonly SourceRow[]): Forest {
  const walk = (nodes: TreeNode[], base: string[]): TreeNode[] =>
    nodes.map((n) => {
      const rows = mergeFlipped(n.flipped, source, n.resetSeen);
      const c = cloneConstraints(n.constraints);
      const res = applyFlipped(c, n.flippedApplied, rows);
      const candidateSet = candidates(base, c);
      return { ...n, constraints: c, flipped: rows, flippedApplied: res.applied, candidateSet, branches: walk(n.branches, candidateSet) };
    });
  return walk(forest, dictionary);
}

/** Replaces a node's flipped rows with the player's edited version. */
export function setFlippedRows(
  dictionary: string[],
  forest: Forest,
  id: string,
  rows: readonly FlippedRow[],
): Result<Forest, TreeError> {
  const node = findNode(forest, id);
  if (!node) return fail('not_found', 'node not found');
  const copy: FlippedRow[] = rows.map((r) => ({ key: r.key, cells: r.cells.map((c) => ({ ...c })) }));
  const dry = applyFlipped(cloneConstraints(node.constraints), node.flippedApplied, copy);
  if (dry.error) return fail('position_conflict', dry.error);
  const value = editNode(dictionary, forest, id, (n) => {
    const constraints = cloneConstraints(n.constraints);
    const res = applyFlipped(constraints, n.flippedApplied, copy);
    return { ...n, constraints, flipped: copy, flippedApplied: res.applied };
  });
  return { ok: true, value };
}
/** Creates a Tree initialized from the Board guesses with derived Eliminated_Letters. Req 5.3. */
export function createTree(
  dictionary: string[],
  boardGuesses: readonly BoardGuess[],
  id: string = nextId('tree'),
): TreeNode {
  const constraints: Constraints = {
    guesses: boardGuesses.map((g) => ({ word: g.word, pattern: [...g.pattern] as Pattern })),
    eliminated: new Set<string>(), // filled in from the guesses when the player presses Set word
    known: [null, null, null, null, null],
    presentNotAt: [],
  };
  return { id, word: null, constraints, candidateSet: candidates(dictionary, constraints), branches: [] };
}

/** Finds a node by id anywhere in the forest. */
export function findNode(forest: Forest, id: string): TreeNode | null {
  for (const n of forest) {
    if (n.id === id) return n;
    const f = findNode(n.branches, id);
    if (f) return f;
  }
  return null;
}

/** Recomputes a node and all of its descendants. Descendants filter their parent's set. */
function recomputeSubtree(node: TreeNode, base: string[]): TreeNode {
  const candidateSet = candidates(base, node.constraints);
  return {
    ...node,
    candidateSet,
    branches: node.branches.map((b) => recomputeSubtree(b, candidateSet)),
  };
}

/**
 * Applies `edit` to the node with `id` and recomputes only that node and its descendants.
 * Other nodes keep their object identity. Req 5.9.
 */
function editNode(
  dictionary: string[],
  forest: Forest,
  id: string,
  edit: (n: TreeNode) => TreeNode,
  parentSet: string[] = dictionary,
): Forest {
  return forest.map((n) => {
    if (n.id === id) return recomputeSubtree(edit(n), parentSet);
    if (!containsId(n.branches, id)) return n;
    return { ...n, branches: editNode(dictionary, n.branches, id, edit, n.candidateSet) };
  });
}

function containsId(forest: Forest, id: string): boolean {
  return findNode(forest, id) !== null;
}

/** Adds a guess to the node's constraints, adding newly absent (all-grey) letters as eliminated. */
function withGuess(c: Constraints, guess: BoardGuess, autoEliminate = true): Constraints {
  const next = cloneConstraints(c);
  const before = deriveEliminated(c.guesses);
  next.guesses.push({ word: guess.word, pattern: [...guess.pattern] as Pattern });
  for (const ch of autoEliminate ? deriveEliminated(next.guesses) : []) {
    if (!before.has(ch) && !next.known.includes(ch)) next.eliminated.add(ch);
  }
  return next;
}

/** Req 5.2: every Tree and Branch includes a newly submitted Board Guess. */
export function addBoardGuessToAll(dictionary: string[], forest: Forest, guess: BoardGuess): Forest {
  const walk = (nodes: TreeNode[], base: string[]): TreeNode[] =>
    nodes.map((n) => {
      const constraints = withGuess(n.constraints, guess, n.word !== null);
      const candidateSet = candidates(base, constraints);
      return { ...n, constraints, candidateSet, branches: walk(n.branches, candidateSet) };
    });
  return walk(forest, dictionary);
}

/** Adds a new Tree initialized from the Board. Req 5.3. */
export function addTree(
  dictionary: string[],
  forest: Forest,
  boardGuesses: readonly BoardGuess[],
  id?: string,
): Forest {
  return [...forest, createTree(dictionary, boardGuesses, id)];
}

/** Colors this word's letters can be given from what the guesses already show. null means unknown. */
function autofillColors(word: string, guesses: readonly BoardGuess[]): (Color | null)[] {
  const exact = [...guesses].reverse().find((g) => g.word === word);
  if (exact) return [...exact.pattern];
  const eliminated = deriveEliminated(guesses);
  const present = new Set<string>();
  for (const g of guesses) [...g.word].forEach((ch, i) => g.pattern[i] !== 'grey' && present.add(ch));
  return [...word].map((ch, i) => {
    if (guesses.some((g) => g.word[i] === ch && g.pattern[i] === 'green')) return 'green';
    if (eliminated.has(ch)) return 'grey';
    if (present.has(ch)) return 'yellow';
    return null;
  });
}

/** Sets the node's word and fills eliminated letters and known positions from its letters. */
function applyAutofill(n: TreeNode, word: string): TreeNode {
  const c = cloneConstraints(n.constraints);
  const prev = n.auto;
  if (prev) {
    // Undo what the previous word filled in, so a replaced word does not leave stale entries.
    for (const l of prev.eliminated) c.eliminated.delete(l);
    prev.known.forEach((l, i) => {
      if (l && c.known[i] === l) c.known[i] = null;
    });
    c.presentNotAt = c.presentNotAt.filter(
      (p) => !prev.presentNotAt.some((q) => q.letter === p.letter && q.position === p.position),
    );
  }
  const colors = autofillColors(word, c.guesses);
  const auto: AutoFill = { word, colors, eliminated: [], known: [null, null, null, null, null], presentNotAt: [] };
  [...word].forEach((ch, i) => {
    if (colors[i] === 'green' && c.known[i] === null) {
      c.known[i] = ch;
      auto.known[i] = ch;
    } else if (colors[i] === 'yellow' && !c.presentNotAt.some((p) => p.letter === ch && p.position === i)) {
      c.presentNotAt.push({ letter: ch, position: i });
      auto.presentNotAt.push({ letter: ch, position: i });
    }
  });
  for (const ch of new Set(word)) {
    const allGrey = [...word].every((w, i) => w !== ch || colors[i] === 'grey');
    if (allGrey && !c.known.includes(ch) && !c.eliminated.has(ch)) {
      c.eliminated.add(ch);
      auto.eliminated.push(ch);
    }
  }
  return { ...n, word, constraints: c, auto };
}

/**
 * Re-derives what the letter rows add to the constraints c (a clone the caller owns). First undoes
 * what the previous rows added, then applies the new rows. Green fixes a position, yellow marks a
 * letter present but not there, and grey eliminates a letter that is not in the word in any other way.
 * Returns an error message if two rows put different letters in the same position.
 */
function applyLetterRows(
  c: Constraints,
  prev: LettersApplied | undefined,
  rows: readonly LetterRow[],
): { applied: LettersApplied; error: string | null } {
  if (prev) {
    for (const l of prev.eliminated) c.eliminated.delete(l);
    prev.known.forEach((l, i) => {
      if (l && c.known[i] === l) c.known[i] = null;
    });
    c.presentNotAt = c.presentNotAt.filter(
      (p) => !prev.presentNotAt.some((q) => q.letter === p.letter && q.position === p.position),
    );
  }
  const applied: LettersApplied = { eliminated: [], known: [null, null, null, null, null], presentNotAt: [] };
  let error: string | null = null;
  for (const row of rows) {
    const inWord = new Set<string>();
    for (const cell of row) if (cell.letter && cell.color !== 'grey') inWord.add(cell.letter);
    row.forEach((cell, i) => {
      const l = cell.letter;
      if (!l) return;
      if (cell.color === 'green') {
        if (c.known[i] !== null && c.known[i] !== l) {
          error = `position ${i + 1} has two different letters`;
        } else if (c.known[i] === null) {
          c.known[i] = l;
          applied.known[i] = l;
        }
        c.eliminated.delete(l);
      } else if (cell.color === 'yellow') {
        if (!c.presentNotAt.some((p) => p.letter === l && p.position === i)) {
          c.presentNotAt.push({ letter: l, position: i });
          applied.presentNotAt.push({ letter: l, position: i });
        }
        c.eliminated.delete(l);
      } else if (
        !inWord.has(l) &&
        !c.known.includes(l) &&
        !c.presentNotAt.some((p) => p.letter === l) &&
        !c.eliminated.has(l)
      ) {
        c.eliminated.add(l);
        applied.eliminated.push(l);
      }
    });
  }
  return { applied, error };
}

/** Replaces a node's Add letters rows and recomputes its remaining words. Empty rows are dropped. */
export function setLetterRows(
  dictionary: string[],
  forest: Forest,
  id: string,
  rows: readonly LetterRow[],
): Result<Forest, TreeError> {
  const node = findNode(forest, id);
  if (!node) return fail('not_found', 'node not found');
  const kept: LetterRow[] = rows
    .filter((r) => r.some((cell) => cell.letter))
    .map((r) => Array.from({ length: 5 }, (_, i) => ({ letter: r[i]?.letter ?? '', color: r[i]?.color ?? 'grey' })));
  const dry = applyLetterRows(cloneConstraints(node.constraints), node.lettersApplied, kept);
  if (dry.error) return fail('position_conflict', dry.error);
  const value = editNode(dictionary, forest, id, (n) => {
    const constraints = cloneConstraints(n.constraints);
    const res = applyLetterRows(constraints, n.lettersApplied, kept);
    return { ...n, constraints, letters: kept, lettersApplied: res.applied };
  });
  return { ok: true, value };
}

/** Add letters rows shown as read-only guesses, e.g. in a Branch that inherits them. */
function lettersAsGuesses(rows: readonly LetterRow[] | undefined): BoardGuess[] {
  return (rows ?? []).map((r) => ({
    word: r.map((cell) => cell.letter || ' ').join(''),
    pattern: r.map((cell) => cell.color) as Pattern,
  }));
}

/**
 * Clears a node back to a blank slate: no word, no eliminated letters, no known positions, no child
 * Branches and no recorded guesses. A Branch goes back to how it was when it was created instead.
 */
export function resetNode(dictionary: string[], forest: Forest, id: string): Forest {
  if (!findNode(forest, id)) return forest;
  return editNode(dictionary, forest, id, (n) => {
    // Remember the flipped rows that existed, so they do not all come straight back.
    const resetSeen: Record<string, number> = { ...(n.resetSeen ?? {}) };
    for (const r of n.flipped ?? []) resetSeen[r.key] = Math.max(resetSeen[r.key] ?? 0, visibleLetters(r.cells));
    return {
    id: n.id,
    word: null,
    constraints: n.base
      ? cloneConstraints(n.base)
      : { guesses: [], eliminated: new Set<string>(), known: [null, null, null, null, null], presentNotAt: [] },
    candidateSet: [],
    branches: [],
    base: n.base,
    colored: n.base ? n.colored : undefined,
    resetSeen,
    };
  });
}

/** Sets the typed word of a node, accepted only if in the dictionary. Req 5.6. */
export function setNodeWord(
  dictionary: string[],
  forest: Forest,
  id: string,
  word: string,
  allowed: readonly string[] | ReadonlySet<string> = dictionary,
): Result<Forest, TreeError> {
  if (!findNode(forest, id)) return fail('not_found', 'node not found');
  const v = validateGuess(word.toLowerCase(), allowed);
  if (!v.ok) return v;
  return { ok: true, value: editNode(dictionary, forest, id, (n) => applyAutofill(n, v.value)) };
}
/**
 * Adds a Branch under `parentId`, using a hypothetical color pattern for the parent's word.
 * The Branch copies the parent's constraints and adds that guess. Req 5.5.
 */
export function addBranch(
  dictionary: string[],
  forest: Forest,
  parentId: string,
  pattern: Pattern,
  id: string = nextId('branch'),
): Result<Forest, TreeError> {
  const parent = findNode(forest, parentId);
  if (!parent) return fail('not_found', 'node not found');
  if (!parent.word) return fail('no_word', 'enter a word before adding a branch');
  const constraints = withGuess(parent.constraints, { word: parent.word, pattern });
  const branch: TreeNode = {
    id,
    word: null,
    constraints,
    candidateSet: candidates(parent.candidateSet, constraints),
    branches: [],
    colored: [
      ...(parent.colored ?? []),
      ...lettersAsGuesses(parent.letters),
      { word: parent.word, pattern: [...pattern] as Pattern },
    ],
    base: cloneConstraints(constraints),
    flipped: parent.flipped?.map((r) => ({ key: r.key, cells: r.cells.map((c) => ({ ...c })) })),
    flippedApplied: parent.flippedApplied && {
      eliminated: [...parent.flippedApplied.eliminated],
      known: [...parent.flippedApplied.known],
      presentNotAt: parent.flippedApplied.presentNotAt.map((q) => ({ ...q })),
    },
    resetSeen: parent.resetSeen && { ...parent.resetSeen },
  };
  const value = editNodeShallow(forest, parentId, (n) => ({ ...n, branches: [...n.branches, branch] }));
  return { ok: true, value };
}

/** Replaces one node without recomputing anything (used when only adding a child). */
function editNodeShallow(forest: Forest, id: string, edit: (n: TreeNode) => TreeNode): Forest {
  return forest.map((n) => {
    if (n.id === id) return edit(n);
    if (!containsId(n.branches, id)) return n;
    return { ...n, branches: editNodeShallow(n.branches, id, edit) };
  });
}

/** Removes a Tree or Branch and its descendants. Req 5.7. */
export function removeNode(forest: Forest, id: string): Forest {
  if (!containsId(forest, id)) return forest;
  const out: TreeNode[] = [];
  for (const n of forest) {
    if (n.id === id) continue;
    out.push(containsId(n.branches, id) ? { ...n, branches: removeNode(n.branches, id) } : n);
  }
  return out;
}

/**
 * Adds the a-z letters in `text` as Eliminated_Letters. Non-letters are ignored and duplicates
 * collapse. If any letter is a Known_Position letter in the same node, nothing changes and a
 * conflict is returned. Req 6.4, 6.6, 6.7, 6.8.
 */
export function addEliminated(
  dictionary: string[],
  forest: Forest,
  id: string,
  text: string,
): Result<Forest, TreeError> {
  const node = findNode(forest, id);
  if (!node) return fail('not_found', 'node not found');
  const letters = normalizeLetters(text);
  const clash = letters.filter((l) => node.constraints.known.includes(l));
  if (clash.length > 0) {
    return fail('conflict', `cannot eliminate ${clash.join(', ')}: already a known position letter`);
  }
  const value = editNode(dictionary, forest, id, (n) => {
    const constraints = cloneConstraints(n.constraints);
    for (const l of letters) constraints.eliminated.add(l);
    return { ...n, constraints };
  });
  return { ok: true, value };
}

/**
 * Restores a letter and recomputes. Req 6.5. Grey squares of that letter in Add letters rows and in
 * flipped rows are blanked, since the letter is no longer eliminated and those squares would say otherwise.
 */
export function removeEliminated(dictionary: string[], forest: Forest, id: string, letter: string): Forest {
  const l = letter.toLowerCase();
  if (!findNode(forest, id)) return forest;
  return editNode(dictionary, forest, id, (n) => {
    const constraints = cloneConstraints(n.constraints);
    constraints.eliminated.delete(l);
    let { letters, lettersApplied, flipped, flippedApplied } = n;
    if (letters?.some((r) => r.some((cell) => cell.letter === l && cell.color === 'grey'))) {
      letters = letters.map((r) =>
        r.map((cell) => (cell.letter === l && cell.color === 'grey' ? { letter: '', color: 'grey' as Color } : cell)),
      );
      lettersApplied = applyLetterRows(constraints, lettersApplied, letters).applied;
    }
    if (flipped?.some((r) => r.cells.some((cell) => cell.letter === l && cell.color === 'grey' && !cell.partial))) {
      flipped = flipped.map((r) => ({
        key: r.key,
        cells: r.cells.map((cell) =>
          cell.letter === l && cell.color === 'grey' && !cell.partial
            ? { letter: '', color: 'grey' as Color, edited: true }
            : cell,
        ),
      }));
      flippedApplied = applyFlipped(constraints, flippedApplied, flipped).applied;
    }
    return { ...n, constraints, letters, lettersApplied, flipped, flippedApplied };
  });
}/** Advanced_Dialog validation: two different letters at the same known position is an error. Req 7.5. */
export function validateAdvanced(entries: readonly AdvancedEntry[]): Result<AdvancedEntry[], TreeError> {
  const at = new Map<number, string>();
  for (const e of entries) {
    if (e.mode !== 'known') continue;
    const prev = at.get(e.position);
    if (prev !== undefined && prev !== e.letter) {
      return fail('position_conflict', `position ${e.position + 1} has two different letters`);
    }
    at.set(e.position, e.letter);
  }
  return { ok: true, value: [...entries] };
}

/**
 * Confirms an Advanced_Dialog: replaces the node's Known_Positions and present-not-at
 * constraints. Req 7.3, 7.4, 7.5.
 */
export function applyAdvanced(
  dictionary: string[],
  forest: Forest,
  id: string,
  entries: readonly AdvancedEntry[],
  eliminated?: readonly string[],
  addedColored: readonly BoardGuess[] = [],
): Result<Forest, TreeError> {
  const node = findNode(forest, id);
  if (!node) return fail('not_found', 'node not found');
  const v = validateAdvanced(entries);
  if (!v.ok) return v;
  const known: (string | null)[] = [null, null, null, null, null];
  const presentNotAt: { letter: string; position: number }[] = [];
  for (const e of entries) {
    const letter = e.letter.toLowerCase();
    if (e.mode === 'known') known[e.position] = letter;
    else if (!presentNotAt.some((p) => p.letter === letter && p.position === e.position)) {
      presentNotAt.push({ letter, position: e.position });
    }
  }
  const nextEliminated = eliminated ? new Set(eliminated.map((l) => l.toLowerCase())) : node.constraints.eliminated;
  const clash = known.filter((l): l is string => l !== null && nextEliminated.has(l));
  if (clash.length > 0) {
    return fail('conflict', `${clash.join(', ')} is eliminated; remove it from the elimination list first`);
  }
  const value = editNode(dictionary, forest, id, (n) => {
    const constraints = cloneConstraints(n.constraints);
    constraints.known = known;
    constraints.presentNotAt = presentNotAt;
    constraints.eliminated = new Set(nextEliminated);
    return addedColored.length > 0 ? { ...n, constraints, colored: [...(n.colored ?? []), ...addedColored] } : { ...n, constraints };
  });
  return { ok: true, value };
}
