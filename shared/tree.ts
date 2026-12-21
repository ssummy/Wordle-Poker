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
  /** What Set word filled in from known guesses. null colors mean nothing is known about that letter. */
  auto?: AutoFill;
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
    colored: [...(parent.colored ?? []), { word: parent.word, pattern: [...pattern] as Pattern }],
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

/** Restores a letter and recomputes. Req 6.5. */
export function removeEliminated(dictionary: string[], forest: Forest, id: string, letter: string): Forest {
  if (!findNode(forest, id)) return forest;
  return editNode(dictionary, forest, id, (n) => {
    const constraints = cloneConstraints(n.constraints);
    constraints.eliminated.delete(letter.toLowerCase());
    return { ...n, constraints };
  });
}

/** Advanced_Dialog validation: two different letters at the same known position is an error. Req 7.5. */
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
