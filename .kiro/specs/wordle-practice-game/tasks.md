# Implementation Plan: Wordle Practice Game

## Overview

The implementation is TypeScript throughout. It starts with the pure shared core (`/shared`), then builds the Tree model, then the authoritative server engine, then the WebSocket gateway, then the React client. Solo_Mode is wired first on top of the shared core. Party_Mode is wired last on top of the server. Property tests use Vitest and fast-check (at least 100 runs each) and carry the tag `Feature: wordle-practice-game, Property N: ...`.

## Tasks

- [x] 1. Set up project structure and shared types
  - Create `shared/`, `server/`, `client/` packages with TypeScript, Vite + React (client), Node + `ws` (server), Vitest, and fast-check
  - Define shared types in `shared/types.ts`: `Color`, `Pattern`, `Constraints`, `Pie`, `MaskedTile`, `TileReq`, `ConditionalMove`, `InvitePayload`, `Result`, `Action`, `Room`, `Player`, `RoomView`
  - Copy or serve `answers.txt` as a static asset for the client and make it readable by the server
  - _Requirements: 1.1_

- [x] 2. Implement dictionary, feedback, and board logic
  - [x] 2.1 Implement `parseDictionary`, `feedback`, and `validateGuess`
    - `shared/dictionary.ts`: keep valid five-letter a to z lines, warn on others with line numbers
    - `shared/feedback.ts`: two-pass Wordle algorithm that handles repeated letters
    - `shared/validate.ts`: return "too short" or "not in word list" errors
    - _Requirements: 1.2, 1.3, 2.2, 2.3, 2.4, 5.6, 17.4_

  - [ ]* 2.2 Write property test for dictionary parsing
    - **Property 1: Dictionary parsing keeps exactly the valid lines**
    - **Validates: Requirements 1.2, 1.3**

  - [ ]* 2.3 Write property test for feedback
    - **Property 2: Feedback matches the reference Wordle algorithm**
    - Write an independent reference implementation in the test directory
    - **Validates: Requirements 2.2, 2.5, 17.4**

  - [ ]* 2.4 Write property test for guess validation
    - **Property 3: Guess validation**
    - **Validates: Requirements 2.3, 2.4, 5.6**

  - [x] 2.5 Implement the board state machine
    - `shared/board.ts`: add guesses, track `playing`, `won`, `lost`, guess count, and reject guesses after completion
    - Include secret selection with an injectable RNG
    - _Requirements: 1.5, 2.5, 2.6, 11.4_

  - [ ]* 2.6 Write property test for the board state machine
    - **Property 4: Board state machine**
    - **Validates: Requirements 2.5, 2.6, 11.4**

- [x] 3. Implement candidate filtering and Letter_Pie statistics
  - [x] 3.1 Implement `candidates`
    - `shared/filter.ts`: intersect guess-pattern, eliminated-letter, known-position, and present-not-at predicates
    - _Requirements: 6.4, 7.3, 7.4, 17.1, 17.2, 17.3_

  - [ ]* 3.2 Write property test for candidate filtering soundness and completeness
    - **Property 5: Candidate filtering is sound and complete**
    - Compare against a naive reference predicate
    - **Validates: Requirements 6.4, 7.3, 7.4**

  - [ ]* 3.3 Write property test that the secret is never filtered out
    - **Property 6: The secret word is never filtered out**
    - **Validates: Requirements 17.1**

  - [ ]* 3.4 Write property test for idempotence and order independence
    - **Property 7: Candidate filtering is idempotent and order independent**
    - **Validates: Requirements 17.2, 17.3**

  - [x] 3.5 Implement `pies` and largest-remainder percentage rounding
    - `shared/pies.ts`: grey, yellow, green counts and percentages per letter, `null` for an empty set
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.8_

  - [ ]* 3.6 Write property test for Letter_Pie partitioning
    - **Property 8: Letter_Pie partitions the Candidate_Set**
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.5, 4.6**

- [x] 4. Implement the Tree and Branch model
  - [x] 4.1 Implement tree operations
    - `shared/tree.ts`: initialize a Tree from Board guesses (with derived Eliminated_Letters), add and remove Branches and Trees, add and remove Eliminated_Letters with normalization and conflict detection, apply Known_Positions and present-not-at constraints, validate Advanced_Dialog assignments, recompute only the edited node and its descendants
    - Update every Tree when a new Board Guess is submitted
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.7, 5.8, 5.9, 6.4, 6.5, 6.6, 6.7, 6.8, 7.3, 7.4, 7.5_

  - [ ]* 4.2 Write property test for Tree initialization
    - **Property 9: Tree initialization from Board guesses**
    - **Validates: Requirements 5.3**

  - [ ]* 4.3 Write property test for edit isolation
    - **Property 10: Tree edits are isolated to the edited subtree**
    - **Validates: Requirements 5.7, 5.9**

  - [ ]* 4.4 Write property test for elimination list behavior
    - **Property 11: Elimination list normalization and round trip**
    - **Validates: Requirements 6.5, 6.6, 6.7, 6.8**

  - [ ]* 4.5 Write property test for Advanced_Dialog validation
    - **Property 12: Advanced_Dialog rejects conflicting positions**
    - **Validates: Requirements 7.5**

  - [ ]* 4.6 Write unit tests for Tree examples and HUD performance
    - STARE vs STAKE initialization shows S, T, A, E green, R grey, and removes R from the available letters
    - `candidates` plus `pies` over 3,000 words completes in under 200 ms
    - _Requirements: 4.7, 5.4_

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement the shared Party_Mode logic
  - [x] 6.1 Implement masking and reveal rules
    - `shared/mask.ts`: `maskGuess` (colors always, letters only when revealed, at every position)
    - `shared/reveal.ts`: `DEFAULT_REVEALED`, `nextRevealed`
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 13.1, 13.2, 13.3, 13.4, 13.5, 13.9_

  - [ ]* 6.2 Write property test for masking
    - **Property 18: Masking shows colors always and letters only when revealed**
    - **Validates: Requirements 12.1, 12.2, 12.3, 12.4, 12.5**

  - [ ]* 6.3 Write property test for Revealed_Letters derivation
    - **Property 21: Revealed_Letters derivation**
    - **Validates: Requirements 13.2, 13.3, 13.4, 13.5, 13.9**

  - [x] 6.4 Implement time accounting and formatting
    - `shared/timebank.ts`: `turnTimeLeft`, `bankConsumed`, `bankRemaining`, `formatBank` (`m:ss`) and its parser
    - _Requirements: 11.6, 18.3, 18.4, 18.5, 18.6_

  - [ ]* 6.5 Write property test for Time_Bank accounting
    - **Property 26: Time_Bank accounting**
    - **Validates: Requirements 18.2, 18.3, 18.4, 18.5, 18.9**

  - [ ]* 6.6 Write property test for Time_Bank display format
    - **Property 27: Time_Bank display format**
    - **Validates: Requirements 18.6**

  - [x] 6.7 Implement condition evaluation and serializers
    - `shared/moves.ts`: `conditionMet`, `serializeMove`, `parseMove`, `serializeInvite`, `parseInvite`, `ParseError`
    - _Requirements: 15.3, 15.6, 15.7, 17.5, 17.6_

  - [ ]* 6.8 Write property test for serialization round trips
    - **Property 25: Conditional_Move and invite round trips**
    - **Validates: Requirements 17.5, 17.6**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Implement the server game engine
  - [x] 8.1 Implement the Room manager
    - `server/rooms.ts`: 128-bit base64url tokens, create Room, join with name and capacity validation, reconnect tokens, host transfer, 10-minute expiry, unavailable-room lookup
    - _Requirements: 8.1, 8.4, 8.5, 8.6, 8.7, 16.4, 16.5_

  - [ ]* 8.2 Write property tests for joining and tokens
    - **Property 13: Room join validation**
    - **Property 14 (token uniqueness part): Room tokens are unique**
    - **Validates: Requirements 8.1, 8.6, 8.7**

  - [x] 8.3 Implement `applyAction` for start, guess, turn flow, and round end
    - `server/engine.ts`: `start` (at least 2 Players, Seats, Secret_Words, Round 1 Revealed_Letters), `guess` (Active_Player only, dictionary validation, apply, advance past eliminated Players), Round end detection, `nextRound` on Host confirmation, fixed Practice_HUD setting
    - Return `Result` values and never throw
    - _Requirements: 8.8, 8.9, 9.1, 9.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.9, 11.10, 13.1, 16.6, 18.18_

  - [ ]* 8.4 Write property tests for start, settings, turn order, and round end
    - **Property 14: Room tokens are unique and the game start precondition**
    - **Property 15: Settings are fixed once the game starts**
    - **Property 16: Only the Active_Player can guess, and turns advance in order**
    - **Property 17: Round ends when all non-eliminated boards are complete**
    - **Validates: Requirements 8.8, 8.9, 9.4, 11.1, 11.2, 11.3, 11.5, 11.10, 18.12, 18.18**

  - [x] 8.5 Add Pre_Move, Conditional_Move, and Flip_Reveal actions to the engine
    - `queuePreMove`, `cancelPreMove`, `addConditionalMove`, `cancelConditionalMove`, `flipReveal`
    - Resolve Conditional_Moves by priority, then Pre_Move, at turn start (within 1 second), and clear queue entries when used or cancelled
    - Grant a Flip_Reveal on a First_Guess when E is in the Revealed_Letters, and discard an unused grant when the holder guesses
    - Compute each Round's Revealed_Letters from `nextRevealed`
    - _Requirements: 11.7, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 14.1, 14.2, 14.3, 14.4, 14.6, 14.7, 15.4, 15.5, 15.6, 15.8, 15.9, 15.10, 15.12_

  - [ ]* 8.6 Write property tests for move queues and Flip_Reveal
    - **Property 22: Flip_Reveal lifecycle**
    - **Property 23: Pre_Move queue behavior**
    - **Property 24: Conditional_Move resolution**
    - **Validates: Requirements 13.6, 13.7, 13.8, 14.1, 14.2, 14.3, 14.4, 14.6, 14.7, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.12**

  - [x] 8.7 Implement `tick`, elimination, rejoin, and disconnect handling
    - `server/tick.ts`: derive Time_Bank from timestamps, eliminate at zero (mark Board lost, clear queues, advance turn), apply drain to a disconnected Active_Player, skip Players disconnected over 120 seconds, submit queued moves at timer expiry, handle `rejoin` and its next-Round return with a reset bank of 213 seconds and a new Secret_Word, reconnect restore
    - _Requirements: 11.7, 11.8, 16.2, 16.3, 18.1, 18.2, 18.3, 18.9, 18.10, 18.11, 18.12, 18.13, 18.15, 18.16, 18.17, 18.19_

  - [ ]* 8.8 Write property tests for elimination, rejoin, reconnect, and host transfer
    - **Property 28: Elimination and rejoin lifecycle**
    - **Property 29: Reconnect and host transfer**
    - **Validates: Requirements 16.2, 16.4, 18.10, 18.11, 18.12, 18.13, 18.14, 18.16, 18.17**

  - [x] 8.9 Implement `viewFor`
    - `server/view.ts`: build `RoomView` per viewer, mask other Players' guesses, hide Secret_Words, Pre_Moves, and Conditional_Moves, set `rejoinVisible` only for the eliminated viewer, and include current Time_Bank and Turn_Timer values
    - _Requirements: 12.1, 12.3, 12.6, 14.5, 15.11, 18.6, 18.14_

  - [ ]* 8.10 Write property tests for view privacy and HUD visibility
    - **Property 19: Views never leak private data**
    - **Property 20: The HUD built from visible information keeps the secret**
    - **Validates: Requirements 9.5, 12.6, 14.5, 15.11**

- [x] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Implement the WebSocket server
  - [x] 10.1 Implement the gateway, timer service, and server entry point
    - `server/gateway.ts`: validate message shape and size, route `Action`s to the engine, send `view` snapshots on every state change and at least once per second, send `error` replies, and handle reconnect tokens and disconnect marking
    - `server/timer.ts`: call `tick` for each Room every 250 ms
    - `server/main.ts`: load `answers.txt` (refuse to start on failure) and serve the static client
    - _Requirements: 1.1, 1.4, 10.5, 16.1, 16.2, 16.6, 18.8, 18.19_

  - [ ]* 10.2 Write integration tests with WebSocket clients
    - Three clients play a Round with auto-moves, state converges, Mini_Board updates arrive within 1 second, non-active clients never receive hidden letters, and reconnect with a token restores state
    - _Requirements: 10.5, 12.6, 16.1, 16.2_

- [x] 11. Implement the React client
  - [x] 11.1 Implement the app shell, dictionary loading, and start screen
    - `client/src/App.tsx` routing between start screen, solo, setup, lobby, and table, based on the URL
    - `client/src/dictionary.ts` loading `answers.txt` with an error banner that disables starting
    - `StartScreen` offering Solo_Mode and Party_Mode and handling Room links with a `NamePrompt`
    - _Requirements: 1.1, 1.3, 1.4, 3.1, 3.3, 3.4, 8.5_

  - [x] 11.2 Implement `Board` and `Keyboard`
    - 6 by 5 grid, on-screen keyboard, physical keyboard handling for letters, Enter, and Backspace, error messages, and win and loss display
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 11.3 Implement the Practice_HUD components
    - `PracticeHUD`, `TreeView`, `BranchView`, `LetterPie` (SVG, hover and focus panel with counts and percentages), `EliminationList` (scrollable, text box), `AdvancedDialog` (confirm disabled on conflict, cancel discards changes), "No remaining words" message, and Candidate_Set size per node
    - _Requirements: 4.1, 4.6, 4.8, 5.5, 5.6, 5.8, 6.1, 6.2, 6.3, 7.1, 7.2, 7.6_

  - [x] 11.4 Wire Solo_Mode
    - `SoloScreen` combining `Board`, `Keyboard`, and `PracticeHUD` using the shared core, with the HUD to the right of the Board
    - Update all Trees on each Board Guess
    - _Requirements: 3.2, 4.7, 5.1, 5.2, 5.3_

  - [x] 11.5 Implement `SetupScreen` and `Lobby`
    - Practice_HUD toggle, create Room, copy-link button with clipboard fallback and confirmation, player list, start button with the "at least 2 Players" message, and "Room is full" and duplicate-name messages
    - _Requirements: 3.3, 8.2, 8.3, 8.6, 8.7, 8.9, 9.1_

  - [x] 11.6 Implement `PokerTable`
    - Vertical layout, `Seat` (name, `MiniBoard`, Time_Bank as `m:ss`, disconnected and eliminated badges), `Spotlight`, `CenterBoard` for the Active_Player, `TurnTimer` with highlighted Time_Bank countdown, interpolation between snapshots, and `RejoinButton` with waiting state
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.6, 10.7, 10.8, 10.9, 10.10, 11.6, 18.6, 18.7, 18.8, 18.14, 18.15_

  - [x] 11.7 Implement move queue UI
    - `PreMovePanel`, `ConditionGrid` modal (preceding Player's masked board, letter and color entry, guess entry, priority ordering, cancel), and the Flip_Reveal tile picker
    - Disable queue controls for eliminated Players
    - _Requirements: 13.6, 14.1, 14.2, 14.4, 15.1, 15.2, 15.3, 15.4, 15.5, 15.9, 15.10, 18.13_

  - [x] 11.8 Wire Party_Mode client to the server
    - `client/src/net.ts` WebSocket client with reconnect token in `sessionStorage`, dispatching actions and storing `RoomView`
    - Show the Practice_HUD in party games only when enabled, with constraints built from the masked view
    - Connect `SetupScreen`, `Lobby`, `PokerTable`, move UI, and round results with Host "next round" confirmation
    - _Requirements: 8.1, 8.4, 9.2, 9.3, 9.5, 11.5, 11.9, 16.1, 16.2_

  - [ ]* 11.9 Write component and snapshot tests
    - Testing Library tests for `Board`, `Keyboard`, `EliminationList`, `AdvancedDialog`, mode routing, setup toggle, and `RejoinButton` visibility
    - Snapshot tests for `PokerTable`, `Seat`, and `MiniBoard`
    - _Requirements: 2.1, 2.7, 3.1, 6.1, 7.5, 9.1, 10.1, 18.14_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design
- Unit and integration tests validate specific examples and edge cases

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "6.4", "6.1", "6.7"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "3.1", "3.5", "6.2", "6.3", "6.5", "6.6", "6.8"] },
    { "id": 3, "tasks": ["2.6", "3.2", "3.3", "3.4", "3.6", "4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4", "4.5", "4.6"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["7"] },
    { "id": 7, "tasks": ["8.1"] },
    { "id": 8, "tasks": ["8.2", "8.3"] },
    { "id": 9, "tasks": ["8.4", "8.5"] },
    { "id": 10, "tasks": ["8.6", "8.7"] },
    { "id": 11, "tasks": ["8.8", "8.9"] },
    { "id": 12, "tasks": ["8.10"] },
    { "id": 13, "tasks": ["9"] },
    { "id": 14, "tasks": ["10.1", "11.1", "11.2", "11.3"] },
    { "id": 15, "tasks": ["10.2", "11.4", "11.5", "11.6", "11.7"] },
    { "id": 16, "tasks": ["11.8"] },
    { "id": 17, "tasks": ["11.9"] },
    { "id": 18, "tasks": ["12"] }
  ]
}
```
