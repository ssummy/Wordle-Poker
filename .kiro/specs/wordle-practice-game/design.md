# Design Document

## Overview

The Wordle Practice Game is a TypeScript web application with two modes.

- **Solo_Mode** runs entirely in the browser. It shows a Wordle board and a Practice_HUD whose Trees compute Letter_Pie statistics over a Candidate_Set.
- **Party_Mode** is a multiplayer poker-table game. An authoritative Node.js server owns all Room state and validates every action. Browsers connect over WebSocket.

The central design decision is a **shared pure core** (`/shared`) used by both client and server. It contains the feedback function, candidate filtering, pie statistics, visibility masking, reveal rules, time-bank math, and the move/invite serializers. Requirement 17.4 (Board and HUD feedback agree) holds by construction because both call the same function. Almost all testable logic lives in this pure core, which suits property-based testing.

### Technology choices and rationale

| Concern | Choice | Rationale |
|---|---|---|
| Language | TypeScript everywhere | Shared types and pure core between client and server. |
| Client | Vite + React | Fast dev loop. Component state maps well to Trees, dialogs, and the table. |
| Server | Node.js + `ws` | Small, sufficient for a few rooms of at most 8 players. Server authority is required by Req 12.6, 16.6, 18.19. |
| Dictionary | `answers.txt` served as a static file | Req 1. The server loads the same file for validation and Secret_Word selection. |
| Tests | Vitest + fast-check | fast-check is an established PBT library for TypeScript. |
| Room IDs | 128-bit random from `crypto.randomBytes`, base64url | Unique and unguessable (Req 8.1). |

### Key design decisions

1. **Server is authoritative in Party_Mode.** Secret_Words and unrevealed letters never leave the server except to the Active_Player (Req 12.6). Other clients receive a *masked* view built by a pure `maskGuess` function.
2. **Time is computed from timestamps, not ticks.** The server stores `turnStartedAt` and derives Turn_Timer and Time_Bank by pure function, so reconnects, disconnected Active_Players, and clock jitter are handled uniformly (Req 18.3, 18.9). A 250 ms server interval triggers broadcasts and elimination checks.
3. **Candidate filtering is constraint based.** A Tree stores constraints (guess/color pairs, Eliminated_Letters, Known_Positions, excluded positions). The Candidate_Set is `filter(dictionary, constraints)`. This makes filtering order-independent and idempotent (Req 17.2, 17.3) and lets one Tree or Branch recompute alone (Req 5.9).
4. **HUD in Party_Mode uses only visible information.** The client builds constraints from the masked board (colors, plus letters only where revealed), so the HUD cannot leak hidden letters (Req 9.5).
5. **Pre_Moves and Conditional_Moves are stored server-side per Player** and never included in other Players' state (Req 14.5, 15.11).

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI: Start, Setup, Lobby, Table, Board, HUD]
    CS[Client state store]
    SH1[shared core]
    UI --> CS --> SH1
  end
  subgraph Server[Node.js server]
    WS[WebSocket gateway]
    RM[Room manager]
    GE[Game engine - reducer]
    TM[Timer service]
    SH2[shared core]
    WS --> RM --> GE --> SH2
    TM --> RM
  end
  DICT[(answers.txt)]
  UI <-- WebSocket JSON --> WS
  Browser -- HTTP GET --> DICT
  Server -- fs read --> DICT
```

### Layers

- **shared core** (pure, no I/O): `feedback`, `filter`, `pies`, `mask`, `reveal`, `timebank`, `serialize`, `dictionary parsing`.
- **Game engine** (server): a reducer `applyAction(room, playerId, action, now) -> { room, events } | Error`. It is deterministic given `now` and an injected RNG, so it is unit testable.
- **Room manager**: maps invite tokens to Rooms, enforces capacity, display names, host transfer, and expiry.
- **Timer service**: calls `tick(room, now)` on each Room every 250 ms. `tick` applies Time_Bank draw-down, elimination, Pre_Move submission at turn start, and disconnect skipping.
- **Client**: renders per-player *views* sent by the server. Solo_Mode uses the shared core directly with no server.

### Turn sequence (Party_Mode)

```mermaid
sequenceDiagram
  participant A as Active_Player client
  participant S as Server
  participant O as Other clients
  S->>S: advance turn, set turnStartedAt
  S->>S: resolve Conditional_Moves, then Pre_Move
  alt move auto-submitted
    S->>S: applyGuess
  else manual
    A->>S: submitGuess(word)
    S->>S: validate (active, dictionary, length)
    S->>S: applyGuess
  end
  S->>A: view with full letters
  S->>O: view with masked letters
  S->>S: advance to next non-eliminated Player
```

## Components and Interfaces

### Shared core (`/shared`)

```ts
type Color = 'green' | 'yellow' | 'grey';
type Pattern = [Color, Color, Color, Color, Color];

// Req 2.2, 17.4. Standard two-pass Wordle algorithm.
function feedback(guess: string, secret: string): Pattern;

// Req 1.2, 1.3. Returns valid words and the list of skipped lines with line numbers.
function parseDictionary(text: string): { words: string[]; warnings: string[] };

interface Constraints {
  guesses: { word: string; pattern: Pattern }[];
  eliminated: Set<string>;                 // Eliminated_Letters
  known: (string | null)[];                // Known_Positions, length 5
  presentNotAt: { letter: string; position: number }[];  // Advanced_Dialog "present but excludes"
}

// Req 4, 5, 6, 7, 17. A word is a candidate iff it satisfies every constraint.
function candidates(dictionary: string[], c: Constraints): string[];

interface Pie { grey: number; yellow: number; green: number; counts: {grey:number; yellow:number; green:number} }
// Req 4.2-4.5. Returns null when the Candidate_Set is empty.
function pies(word: string, candidateSet: string[]): Pie[] | null;

// Req 12. Masks a guess for non-active viewers.
interface MaskedTile { color: Color; letter: string | null }
function maskGuess(word: string, pattern: Pattern, revealed: Set<string>): MaskedTile[];

// Req 13. Revealed_Letters computation.
const DEFAULT_REVEALED = ['r','l','s','t','n','e'];
function nextRevealed(prevFirstGuess: string | null): { revealed: Set<string>; flipGranted: boolean };

// Req 18. Pure time accounting.
interface TurnClock { turnStartedAt: number; submittedAt: number | null }
function turnTimeLeft(clock: TurnClock, now: number): number;      // 60s down to 0
function bankConsumed(clock: TurnClock, now: number): number;      // seconds beyond 60s, 0 if within turn timer
function bankRemaining(bankAtTurnStart: number, clock: TurnClock, now: number): number;

// Req 15. Condition evaluation and serialization.
interface TileReq { position: number; letter?: string; color?: Color }
interface ConditionalMove { id: string; requirements: TileReq[]; guess: string }
function conditionMet(reqs: TileReq[], view: MaskedTile[][]): boolean;
function serializeMove(m: ConditionalMove): string;
function parseMove(s: string): ConditionalMove;        // throws ParseError
function serializeInvite(p: InvitePayload): string;
function parseInvite(s: string): InvitePayload;
```

#### Design notes on the pure core

- **feedback**: first pass marks greens and counts the unmatched secret letters. Second pass marks yellow only while that letter's count is positive, otherwise grey.
- **candidates**: a word `w` is a candidate iff
  1. for every recorded guess `g`, `feedback(g.word, w)` equals `g.pattern`;
  2. `w` contains no letter in `eliminated`;
  3. `w[i] == known[i]` wherever `known[i]` is set;
  4. for each `presentNotAt` entry, `w` contains the letter and `w[position] != letter`.

  Using `feedback(g.word, w) == g.pattern` as the test is exact for repeated letters and guarantees that the true Secret_Word is always retained (Req 17.1). Because the result is an intersection of independent predicates, order does not matter and repeated application changes nothing (Req 17.2, 17.3).
- **Eliminated_Letters vs. guess feedback**: Eliminated_Letters are a player-driven what-if layer. Initializing a Tree from the Board adds every letter whose all occurrences in guesses are grey and which has no green/yellow occurrence (Req 5.3, 5.4). A letter that is green or yellow in any guess cannot be eliminated automatically.
- **pies**: for letter `ch` at index `i` of `word`, count candidates with no `ch` (grey), with `ch` at `i` (green), and with `ch` elsewhere but not at `i` (yellow). This is a partition of the candidate set, so percentages sum to 100 (Req 4.5). Percentages are computed from integer counts. Rounding for display uses largest-remainder rounding so displayed values also sum to 100.
- **maskGuess**: a tile shows its letter iff the letter is in `revealed`. Every position holding a revealed letter shows it (Req 12.5). Color is always shown (Req 12.1).
- **nextRevealed**: given the Player's own First_Guess from the previous Round, the set is its distinct letters. `null` means default set and flip is granted since E is present. If the set lacks `e`, add `e` and set `flipGranted = false` (Req 13.4). Otherwise `flipGranted = true` (Req 13.5).
- **Time**: `turnTimeLeft = max(0, 60 - (end - turnStartedAt))` where `end = submittedAt ?? now`. `bankConsumed = max(0, (end - turnStartedAt) - 60)`. Bank is never refunded (Req 18.5).

### Server components

```ts
interface Action =
  | { type: 'join'; name: string }
  | { type: 'start' }
  | { type: 'guess'; word: string }
  | { type: 'queuePreMove'; word: string }
  | { type: 'cancelPreMove' }
  | { type: 'addConditionalMove'; move: ConditionalMove }
  | { type: 'cancelConditionalMove'; id: string }
  | { type: 'flipReveal'; position: number }
  | { type: 'rejoin' }
  | { type: 'nextRound' };

function applyAction(room: Room, playerId: string, a: Action, now: number): Result<Room>;
function tick(room: Room, now: number): Room;
function viewFor(room: Room, playerId: string): RoomView;   // enforces visibility rules
```

`viewFor` is the single place where private data is removed. It never includes other Players' Secret_Words, unrevealed letters, Pre_Moves, or Conditional_Moves.

### WebSocket protocol

JSON messages `{ type, payload }`. Client-to-server messages are the `Action` union. Server-to-client messages are `view` (full `RoomView` snapshot, sent on every state change and at least once per second for clocks), `error` (code and message), and `toast`. Snapshots are small (at most 8 players), so full snapshots are chosen over diffs for simplicity and reliable reconnect (Req 16.1, 16.2). Mini_Boards update well within the 1 s requirement (Req 10.5).

### Client components

- `StartScreen`, `SetupScreen` (Practice_HUD toggle), `Lobby` (copy-link button using `navigator.clipboard`), `NamePrompt`.
- `Board`, `Keyboard` (on-screen plus physical keyboard handlers).
- `PracticeHUD` containing `TreeView`, `BranchView`, `LetterPie` (SVG pie behind each letter, tooltip/focus panel for counts), `EliminationList` (scrollable, text box), `AdvancedDialog`.
- `PokerTable` (vertical layout, `Seat` with name, `MiniBoard`, bank clock, status badges, `Spotlight`), `CenterBoard`, `TurnTimer`, `RejoinButton`.
- `PreMovePanel`, `ConditionGrid` (modal showing the preceding Player's masked board with letter and color entry).
- Debounce is unnecessary for pie recomputation: for a dictionary of about 2,300 words, `candidates` and `pies` are linear scans per Tree and complete in a few milliseconds, which meets the 200 ms target (Req 4.7).

### Tree model

```ts
interface TreeNode {
  id: string;
  word: string | null;
  constraints: Constraints;        // constraints in force at this node
  candidateSet: string[];          // cached; recomputed on edit
  branches: TreeNode[];
}
```

A Branch's constraints start as a copy of its parent node's constraints. The player creates a Branch by choosing a hypothetical color pattern for the parent's word, which adds that guess and pattern to the Branch's constraints. Editing a node's Eliminated_Letters or Known_Positions recomputes that node and its descendants only (Req 5.9).

## Data Models

```ts
interface Room {
  id: string;                     // unguessable token, also the invite link payload
  hostId: string;
  phase: 'lobby' | 'inRound' | 'roundEnd' | 'ended';
  settings: { hudEnabled: boolean; maxPlayers: 8 };   // fixed once started (Req 9.4)
  players: Player[];              // ordered by Seat
  round: number;
  activeIndex: number;
  turnStartedAt: number;          // ms epoch, server clock
  lastConnectedAt: number;        // for 10 minute expiry (Req 16.5)
}

interface Player {
  id: string;
  name: string;                   // unique, non-empty within the Room
  seat: number;
  connected: boolean;
  disconnectedAt: number | null;
  status: 'active' | 'eliminated' | 'waitingRejoin';
  bankSeconds: number;            // Time_Bank at start of current turn, start 213
  secretWord: string;             // server only
  guesses: { word: string; pattern: Pattern }[];   // word server only, patterns public
  boardState: 'playing' | 'won' | 'lost';
  revealed: string[];             // Revealed_Letters this Round
  flipAvailable: boolean;         // Flip_Reveal granted to this Player
  flipTargetId: string | null;    // preceding Player whose First_Guess this Player may flip
  preMove: string | null;         // server only
  conditionalMoves: ConditionalMove[];  // ordered by priority, server only
  firstGuessLastRound: string | null;
}

// What a client receives.
interface RoomView {
  roomId: string; phase: Room['phase']; round: number; settings: Room['settings'];
  you: { id: string; secret?: never; preMove: string | null; conditionalMoves: ConditionalMove[]; flipAvailable: boolean; status: Player['status'] };
  players: {
    id: string; name: string; seat: number; connected: boolean; status: Player['status'];
    bankSeconds: number;                      // already reduced by elapsed time at snapshot
    board: { tiles: MaskedTile[] }[];         // letters populated only per visibility rules
    boardState: Player['boardState'];
  }[];
  activeId: string | null;
  turnSecondsLeft: number;
  rejoinVisible: boolean;                     // true only for the eliminated viewer
}
```

Dictionary file format: UTF-8, one lowercase word per line. Blank lines are ignored. Other malformed lines are skipped with `console.warn` (Req 1.3).

### Wire formats (Req 17.5, 17.6)

`serializeMove` produces a compact text form: `guess|pos:letter:color,pos:letter:color` with `_` for an absent letter or color, for example `crane|0:c:g,2:_:y`. `serializeInvite` encodes `{ roomId, v: 1 }` as base64url JSON. Parsers validate shape and throw `ParseError` on malformed input.

### Round lifecycle

1. `start`: requires at least 2 Players (Req 8.8, 8.9). Assign Seats in join order. Each Player gets a Secret_Word chosen uniformly from the Dictionary with an injected RNG. `revealed = DEFAULT_REVEALED` for Round 1.
2. Each turn the server resolves, in order: Conditional_Moves by priority, then Pre_Move, then waits for a manual Guess. Auto-submission occurs within 1 s of turn start (Req 14.3). If the Turn_Timer hits 0 with a queued move, the move is submitted (Req 11.7).
3. A Player's First_Guess is recorded. If their `revealed` contains `e` and it is their First_Guess, the next non-eliminated Player receives a Flip_Reveal (Req 13.5). The grant is discarded when that Player submits a Guess (Req 13.7).
4. Round ends when every non-eliminated Player's Board is won, lost, or has 6 Guesses, or every Player is eliminated (Req 11.5, 18.18).
5. On `nextRound` (Host confirmation), waiting-to-rejoin Players return with a reset bank of 213 and a new Secret_Word at their original Seat (Req 18.16). Eliminated Players who have not pressed rejoin stay out of the turn order. `revealed` for each Player comes from `nextRevealed(player.firstGuessLastRound)`.

### Elimination handling

`tick` computes `bankRemaining`. When it reaches 0 for the Active_Player, the server sets `status = 'eliminated'`, `boardState = 'lost'`, clears `preMove` and `conditionalMoves` (Req 18.11), and advances to the next non-eliminated Player. The same path runs for a disconnected Active_Player (Req 18.9). A Player disconnected for more than 120 s is skipped without elimination until reconnect (Req 16.3).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Dictionary parsing keeps exactly the valid lines

For any text, `parseDictionary` returns exactly the non-empty lines that are five letters a to z (lowercased), in order, and emits one warning for each non-empty line that is not.

**Validates: Requirements 1.2, 1.3**

### Property 2: Feedback matches the reference Wordle algorithm

For any guess and secret of five letters a to z, `feedback` equals the output of an independent reference implementation of the standard two-pass algorithm. Also, all tiles are green if and only if guess equals secret, and for each letter the number of non-grey tiles never exceeds that letter's count in the secret.

**Validates: Requirements 2.2, 2.5, 17.4**

### Property 3: Guess validation

For any string and dictionary, `validateGuess` accepts it if and only if it is five letters and in the dictionary. Strings shorter than five letters yield the "too short" error, and other non-members yield the "not in word list" error. Tree and Branch word entry uses the same validator.

**Validates: Requirements 2.3, 2.4, 5.6**

### Property 4: Board state machine

For any secret and any sequence of valid guesses of length up to 6, the board is `won` with the correct guess count at the first guess equal to the secret, `lost` after the sixth guess if none matched, and otherwise `playing`. No guesses are accepted after the board is complete.

**Validates: Requirements 2.5, 2.6, 11.4**

### Property 5: Candidate filtering is sound and complete

For any dictionary and any constraints (guess patterns, Eliminated_Letters, Known_Positions, present-but-excluded positions), `candidates` returns exactly the words that satisfy every constraint, as determined by a naive reference predicate. In particular, no returned word contains an Eliminated_Letter, every returned word has each Known_Position letter at its position, and every returned word containing a present-but-excluded letter has it elsewhere.

**Validates: Requirements 6.4, 7.3, 7.4**

### Property 6: The secret word is never filtered out

For any secret in the dictionary and any sequence of guesses whose patterns are `feedback(guess, secret)`, the secret is in the Candidate_Set.

**Validates: Requirements 17.1**

### Property 7: Candidate filtering is idempotent and order independent

For any dictionary, guess sequence, and permutation of that sequence, applying the constraints in any order, or applying them twice, produces the same Candidate_Set.

**Validates: Requirements 17.2, 17.3**

### Property 8: Letter_Pie partitions the Candidate_Set

For any non-empty Candidate_Set and any entered word, each Letter_Pie's grey, yellow, and green counts equal the counts obtained by brute force (grey: word lacks the letter, green: letter at the same index, yellow: letter elsewhere), the three counts sum to the size of the set, and the displayed percentages sum to 100. For an empty set, `pies` returns null.

**Validates: Requirements 4.2, 4.3, 4.4, 4.5, 4.6**

### Property 9: Tree initialization from Board guesses

For any secret and any guess sequence, a new Tree contains every guess with its pattern, its Eliminated_Letters are exactly the letters that appear in guesses and are grey in every occurrence, and its Candidate_Set contains the secret.

**Validates: Requirements 5.3**

### Property 10: Tree edits are isolated to the edited subtree

For any forest of Trees and Branches and any edit or removal at one node, every node that is neither the edited node nor one of its descendants is unchanged, and removal removes exactly that node and its descendants.

**Validates: Requirements 5.7, 5.9**

### Property 11: Elimination list normalization and round trip

For any input string and Eliminated_Letters set, adding the string adds exactly its a to z letters (case-folded) with no duplicates, ignoring all other characters. Adding a letter and then removing it restores the original set and Candidate_Set. Adding a letter that is a Known_Position letter in the same Tree leaves the set unchanged and returns a conflict.

**Validates: Requirements 6.5, 6.6, 6.7, 6.8**

### Property 12: Advanced_Dialog rejects conflicting positions

For any assignment of letters to positions in which two different letters are assigned to the same position, validation returns an error. For any assignment without such a conflict, validation succeeds.

**Validates: Requirements 7.5**

### Property 13: Room join validation

For any Room and display name, a join succeeds if and only if the trimmed name is non-empty, not already used in the Room, and the Room has fewer than 8 Players. A rejected join leaves the Room unchanged.

**Validates: Requirements 8.6, 8.7**

### Property 14: Room tokens are unique and the game start precondition

For any set of N generated Room tokens, all are distinct. For any Room, `start` succeeds if and only if it has at least 2 Players, and on success each Player has a distinct Seat and a Secret_Word from the dictionary.

**Validates: Requirements 8.1, 8.8, 8.9, 11.1, 1.5**

### Property 15: Settings are fixed once the game starts

For any Room in progress and any attempt to change the Practice_HUD setting, the setting is unchanged.

**Validates: Requirements 9.4**

### Property 16: Only the Active_Player can guess, and turns advance in order

For any Room state and any Player, a guess from a non-active Player is rejected and leaves the Room unchanged. A valid guess from the Active_Player is applied and the Active_Player becomes the next Player in Seat order who is not eliminated.

**Validates: Requirements 11.2, 11.3, 11.10, 18.12**

### Property 17: Round ends when all non-eliminated boards are complete

For any Room, the Round ends if and only if every non-eliminated Player's Board is won, lost, or has 6 guesses, or every Player is eliminated.

**Validates: Requirements 11.5, 18.18**

### Property 18: Masking shows colors always and letters only when revealed

For any guess, pattern, and Revealed_Letters set, `maskGuess` returns the true color for every tile, returns a letter for a tile if and only if that letter is in the set (hence at every position holding it), and the Active_Player's own view contains all letters.

**Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5**

### Property 19: Views never leak private data

For any Room and any viewer, the serialized `RoomView` contains no other Player's Secret_Word, no unrevealed letter of another Player's guesses, and no other Player's Pre_Move or Conditional_Moves.

**Validates: Requirements 12.6, 14.5, 15.11**

### Property 20: The HUD built from visible information keeps the secret

For any secret and guess sequence, a Candidate_Set built only from the masked view (colors plus revealed letters) contains the secret.

**Validates: Requirements 9.5**

### Property 21: Revealed_Letters derivation

For any Player and previous First_Guess, `nextRevealed` returns the distinct letters of that guess, or the default set when there is none. If `e` is absent it is added and no Flip_Reveal is granted. If `e` is present a Flip_Reveal is granted on the First_Guess. The result is independent of any other Player's guesses.

**Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.9**

### Property 22: Flip_Reveal lifecycle

For any Room, using a granted Flip_Reveal on an unrevealed tile of the preceding Player's First_Guess adds that tile's letter to the preceding Player's Revealed_Letters and consumes the grant. A grant that is unused when the holder submits a Guess is discarded. Any use of a Flip_Reveal that is not held is rejected and leaves the Room unchanged.

**Validates: Requirements 13.6, 13.7, 13.8**

### Property 23: Pre_Move queue behavior

For any Player and word, queueing succeeds if and only if the Player is not the Active_Player, is not eliminated, and the word is in the dictionary. Queueing then cancelling restores the empty queue. When that Player's turn starts, the Pre_Move is submitted as the Player's Guess and the queue is empty afterwards.

**Validates: Requirements 14.1, 14.2, 14.3, 14.4, 14.6, 14.7, 15.12**

### Property 24: Conditional_Move resolution

For any ordered list of Conditional_Moves and any visible preceding board, the submitted Guess is that of the first move whose requirements are all met. A requirement naming a letter is met only by a tile whose letter is visible, and a color-only requirement is evaluated on the color. If none is met, the Pre_Move is used when present, otherwise no move is submitted. Creating a Conditional_Move with a non-dictionary Guess is rejected, and a submitted or cancelled move is removed from the queue.

**Validates: Requirements 15.5, 15.6, 15.7, 15.8, 15.9, 15.10**

### Property 25: Conditional_Move and invite round trips

For any valid Conditional_Move, `parseMove(serializeMove(m))` equals `m`, and serializing the parsed result gives the same text. For any invite payload, `parseInvite(serializeInvite(p))` equals `p`.

**Validates: Requirements 17.5, 17.6**

### Property 26: Time_Bank accounting

For any starting bank, turn start time, optional submit time, and current time, `bankConsumed` is zero while elapsed time is at most 60 seconds, otherwise it equals the elapsed time minus 60 up to the submit time, never decreases as time advances, and stops changing after submission. The remaining bank equals the starting bank minus the consumed amount and is independent of connection state. The bank carries unchanged across Rounds for non-rejoining Players.

**Validates: Requirements 18.2, 18.3, 18.4, 18.5, 18.9**

### Property 27: Time_Bank display format

For any non-negative integer number of seconds, the formatted value is `m:ss` and parses back to the same number of seconds.

**Validates: Requirements 18.6**

### Property 28: Elimination and rejoin lifecycle

For any Room in which the Active_Player's bank reaches zero, that Player becomes eliminated, their Board is lost, their Pre_Move and Conditional_Moves are cleared, their Seat is retained, and the turn moves to the next non-eliminated Player. An eliminated Player's Guesses and queue attempts are rejected, the Rejoin_Button is visible only to that Player, and a rejoin from a non-eliminated Player is rejected. A Player who pressed rejoin returns at the next Round start in the original Seat with a new Secret_Word and a bank of 213 seconds.

**Validates: Requirements 18.10, 18.11, 18.12, 18.13, 18.14, 18.16, 18.17**

### Property 29: Reconnect and host transfer

For any Room and any Player who reconnects within 120 seconds, the Seat, Board, queued moves, and remaining bank are equal to their values at disconnect time (adjusted only by bank drain if they were the Active_Player). For any Room whose Host has been disconnected for more than 120 seconds, the Host becomes the connected Player with the lowest Seat.

**Validates: Requirements 16.2, 16.4**

## Error Handling

| Condition | Handling |
|---|---|
| `answers.txt` fails to load (client or server) | Client shows an error banner and disables Solo and Party start buttons (Req 1.4). Server refuses to start. |
| Malformed dictionary line | Skipped, `console.warn` with line number (Req 1.3). |
| Invalid guess (short, not in list) | Rejected with specific message, board unchanged (Req 2.3, 2.4). |
| Invalid action on server (wrong turn, eliminated, no Flip_Reveal, bad name, full room) | Returns `{ type: 'error', code, message }`. State is not mutated. The reducer returns `Result` values and does not throw. |
| Unknown or ended Room link | "Room unavailable" screen (Req 8.5). |
| Start with fewer than 2 Players | Error "at least 2 Players are required" (Req 8.9). |
| Malformed WebSocket message or invalid payload shape | Dropped with an `error` reply. Server validates every field. Oversized messages are closed. |
| `ParseError` from `parseMove` or `parseInvite` | Treated as invalid input and rejected. |
| Client disconnect | Seat marked disconnected. 120 s grace for state restore, then turns are skipped (Req 16.2, 16.3). Reconnect uses a per-Player secret token stored in `sessionStorage`. |
| Server clock vs. client clock | Clients display the server-provided `turnSecondsLeft` and interpolate locally between snapshots. |
| Clipboard API unavailable | Copy button falls back to selecting the link text and shows a message. |
| Conflicting Eliminated_Letters and Known_Positions | Conflict message, state unchanged (Req 6.8). |

Security: names are length-limited and rendered as text only. Room tokens are random 128-bit values. Secret_Words and hidden letters are only in server memory and the Active_Player's own view.

## Testing Strategy

Property-based testing applies to the shared core and to the Game engine reducer, because they are pure or deterministic with injected time and RNG. It does not apply to rendering, layout, the WebSocket transport, or clipboard behavior, which use example, snapshot, and integration tests instead.

### Property-based tests

- Library: **fast-check** with **Vitest**. Properties are not implemented from scratch.
- Each correctness property above is implemented by a **single** property-based test configured with `numRuns: 100` or more.
- Each test carries a tag comment in the form `Feature: wordle-practice-game, Property {number}: {property text}`.
- Generators: five-letter words drawn from the real dictionary plus arbitrary a to z words; guess sequences up to 6; arbitrary strings including non-letter characters and unicode for parsers; Room states built from random action sequences through the reducer; arbitrary integer timestamps for clock tests.
- Reference implementations (naive `feedback`, naive candidate predicate, brute-force pie counts) live in the test directory and are written independently of the production code.

### Unit and example tests

- Loading `answers.txt` succeeds and yields only valid words (smoke). Load failure disables start (Req 1.1, 1.4).
- STARE vs STAKE Tree initialization example (Req 5.4).
- First Round Revealed_Letters are R, L, S, T, N, E (Req 13.1). Time_Bank starts at 213 (Req 18.1).
- Turn_Timer expiry with and without a queued move (Req 11.7, 11.8). Skipping a Player disconnected over 120 s (Req 16.3). Room expiry after 10 minutes (Req 16.5).
- Mode routing from the start screen and Room link (Req 3). Setup toggle (Req 9.1 to 9.3).
- React component tests (Testing Library) for Board, Keyboard, Elimination_List, Advanced_Dialog, and Rejoin_Button visibility.
- Snapshot tests for Poker_Table, Seat, and Mini_Board rendering (Req 10).
- Performance check: `candidates` plus `pies` for 3,000 words and a 5-letter word completes well under 200 ms (Req 4.7).

### Integration tests

- Spin up the server and 3 WebSocket clients. Play a Round with auto-moves and verify that state converges across clients, Mini_Board updates arrive within 1 s, and the non-active clients' received messages never contain hidden letters (Req 10.5, 16.1, 12.6).
- Reconnect flow using the per-Player token (Req 16.2).
