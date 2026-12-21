# Requirements Document

## Introduction

The Wordle Practice Game is a web browser game that helps players improve at Wordle. It has two modes. Solo Practice Mode shows a Wordle-style board with a Practice HUD beside it. The HUD lets the player test guess trees against the remaining candidate words and shows, for each letter, the share of candidates that would return grey, yellow, or green. Party Mode is a multiplayer poker-table game in a private room. Players take turns playing Wordle in the middle of the table. Other players see all tile colors but only some letters, and the letters revealed on a Player's Board come from that Player's own first Guess in the previous Round. Each Player has a per-turn timer and a Time_Bank. A Player whose Time_Bank is used up is eliminated and can rejoin by pressing a button. Players can queue pre-moves and conditional moves. The candidate word list is read from `answers.txt` in the project root.

## Glossary

- **Game**: The web browser application described in this document.
- **Solo_Mode**: The single-player mode in which one player plays a Wordle board with the Practice HUD.
- **Party_Mode**: The multiplayer mode in which players take turns at a shared poker table in a private room.
- **Dictionary**: The list of five-letter candidate answer words loaded from `answers.txt`.
- **Secret_Word**: The word a player is trying to guess in a given Wordle board.
- **Board**: A Wordle grid of up to 6 guess rows of 5 tiles each.
- **Guess**: A five-letter Dictionary word submitted to a Board.
- **Tile_Color**: The feedback for a letter in a Guess: green (correct letter, correct position), yellow (letter is in the Secret_Word at a different position), or grey (letter is not in the Secret_Word, or all occurrences are already accounted for).
- **Candidate_Set**: The Dictionary words that remain consistent with all feedback from the Guesses made so far, the Eliminated_Letters, and the Known_Positions of a Tree.
- **Practice_HUD**: The panel to the right of the Board that contains Trees.
- **Tree**: A sequence of Guesses in the Practice_HUD, tested against a Candidate_Set, that can have Branches.
- **Branch**: An alternative continuation of a Tree that starts at a chosen node, used to compare outcomes.
- **Letter_Pie**: A pie chart shown behind a letter in a Tree, with grey, yellow, and green segments.
- **Eliminated_Letters**: Letters that the player has marked as absent from the Secret_Word within a Tree or Branch.
- **Known_Positions**: Letters that the player has marked as present at specific positions within a Tree or Branch.
- **Elimination_List**: The scrollable list and text box below each Tree for managing Eliminated_Letters.
- **Advanced_Dialog**: The pop-up UI opened by the Advanced button, used to enter Known_Positions.
- **Room**: A private Party_Mode session identified by a unique invite link.
- **Host**: The player who created the Room.
- **Player**: A participant in a Room, identified by a chosen display name.
- **Seat**: A position around the poker table, assigned by turn order.
- **Poker_Table**: The vertically oriented table view that shows Seats and the center Board.
- **Active_Player**: The Player whose turn it currently is.
- **Spotlight**: A visual highlight on the Active_Player.
- **Mini_Board**: A reduced-size view of a Player's Board progress shown at the Player's Seat.
- **Revealed_Letters**: The set of letters, specific to one Player in one Round, whose identity is shown to the other Players on that Player's Board while that Player is the Active_Player.
- **Round**: One full cycle in which every Player has taken one turn. A Round is one complete party game, with one Board and one Secret_Word per Player.
- **First_Guess**: The first Guess that a Player submits on that Player's Board in a Round.
- **Flip_Reveal**: The action in which a Player chooses one unrevealed tile of the preceding Player's First_Guess and shows the letter of that tile to all Players.
- **Turn_Timer**: The 60-second countdown shown for the Active_Player's turn.
- **Time_Bank**: The reserve of 213 seconds (3 minutes and 33 seconds) that each Player has in addition to the Turn_Timer.
- **Eliminated_Player**: A Player whose Time_Bank has reached zero and who has not yet rejoined.
- **Rejoin_Button**: The button that an Eliminated_Player presses to return to the game.
- **Pre_Move**: A Guess queued by a Player to be submitted automatically when their turn starts.
- **Conditional_Move**: A Guess queued by a Player together with a condition on the preceding Player's Board, submitted automatically when the condition is met at the start of that Player's turn.
- **Condition_Grid**: The pop-up grid showing the preceding Player's Board, on which a Player enters letters and colors to define a Conditional_Move condition.
- **Setup_Screen**: The screen on which the Host configures a Room before the game starts.

## Requirements

### Requirement 1: Dictionary Loading

**User Story:** As a player, I want the game to use a fixed list of possible answers, so that the HUD statistics reflect real Wordle answers.

#### Acceptance Criteria

1. WHEN the Game starts, THE Game SHALL load the Dictionary from `answers.txt`.
2. THE Game SHALL treat each non-empty line of `answers.txt` as one five-letter lowercase word.
3. IF a line of `answers.txt` is not exactly five letters from a to z, THEN THE Game SHALL skip that line and record a warning in the browser console.
4. IF `answers.txt` cannot be loaded, THEN THE Game SHALL display an error message and disable starting a game.
5. WHEN a new Board is created, THE Game SHALL select the Secret_Word uniformly at random from the Dictionary.

### Requirement 2: Wordle Board and Feedback

**User Story:** As a player, I want a board that behaves like the real Wordle, so that my practice transfers to the real game.

#### Acceptance Criteria

1. THE Game SHALL display a Board of 6 rows by 5 tiles and an on-screen keyboard.
2. WHEN a player submits a Guess, THE Game SHALL assign a Tile_Color to each tile using standard Wordle rules, including the handling of repeated letters.
3. IF a submitted Guess is not five letters, THEN THE Game SHALL reject the Guess and display a message stating that the word is too short.
4. IF a submitted Guess is not in the Dictionary, THEN THE Game SHALL reject the Guess and display a message stating that the word is not in the word list.
5. WHEN a Guess equals the Secret_Word, THE Game SHALL mark the Board as won and display the number of Guesses used.
6. WHEN the sixth Guess is submitted and does not equal the Secret_Word, THE Game SHALL mark the Board as lost and display the Secret_Word.
7. WHEN the player presses the on-screen keyboard or the physical keyboard, THE Game SHALL accept letter, Enter, and Backspace input.

### Requirement 3: Mode Selection

**User Story:** As a player, I want to choose between Solo Practice and Party Mode, so that I can play alone or with friends.

#### Acceptance Criteria

1. WHEN the Game opens without a Room link, THE Game SHALL display a start screen offering Solo_Mode and Party_Mode.
2. WHEN the player selects Solo_Mode, THE Game SHALL start a Board with the Practice_HUD displayed to the right of the Board.
3. WHEN the player selects Party_Mode, THE Game SHALL open the Setup_Screen for creating a Room.
4. WHEN the Game opens with a valid Room link, THE Game SHALL prompt the player for a display name and join that Room.

### Requirement 4: Letter Pie Statistics

**User Story:** As a solo player, I want to see what share of remaining words would give each color for every letter I type, so that I can choose better guesses.

#### Acceptance Criteria

1. WHEN a word is entered into a Tree, THE Practice_HUD SHALL display a Letter_Pie behind each letter of the word.
2. THE Practice_HUD SHALL compute the grey segment of a Letter_Pie as the percentage of the Candidate_Set that does not contain the letter.
3. THE Practice_HUD SHALL compute the yellow segment of a Letter_Pie as the percentage of the Candidate_Set that contains the letter at a position other than the letter's position in the entered word.
4. THE Practice_HUD SHALL compute the green segment of a Letter_Pie as the percentage of the Candidate_Set that contains the letter at the letter's position in the entered word.
5. THE Practice_HUD SHALL produce Letter_Pie percentages that sum to 100 percent for every letter when the Candidate_Set contains at least one word.
6. IF the Candidate_Set is empty, THEN THE Practice_HUD SHALL display the message "No remaining words" in place of the Letter_Pies.
7. WHEN the Candidate_Set changes, THE Practice_HUD SHALL update all displayed Letter_Pies within 200 milliseconds for a Dictionary of up to 3,000 words.
8. WHEN the player hovers over or focuses a Letter_Pie, THE Practice_HUD SHALL display the count of words and the percentage for each color.

### Requirement 5: Trees and Branches

**User Story:** As a solo player, I want to build guessing trees and compare branches, so that I can evaluate different strategies against the remaining words.

#### Acceptance Criteria

1. WHEN Solo_Mode starts, THE Practice_HUD SHALL display one Tree.
2. WHEN the player submits a Guess to the Board, THE Practice_HUD SHALL update the default state of every Tree to include that Guess with its Tile_Colors.
3. WHEN the player creates a new Tree, THE Practice_HUD SHALL initialize the Tree with all Guesses made on the Board so far, their Tile_Colors, and the letters those Guesses show to be absent as Eliminated_Letters.
4. WHEN a Tree is initialized for a Board whose only Guess is STARE against the Secret_Word STAKE, THE Practice_HUD SHALL show S, T, A, and E as green and R as grey, and SHALL remove R from the available letters of the Candidate_Set.
5. WHEN the player adds a Branch at a Tree node, THE Practice_HUD SHALL display the Branch alongside the existing Tree with its own Candidate_Set and Letter_Pies.
6. WHEN the player types a word into a Tree or Branch, THE Practice_HUD SHALL accept the word only if the word is in the Dictionary.
7. WHEN the player removes a Branch or a Tree, THE Practice_HUD SHALL remove that Branch or Tree and leave all other Trees and Branches unchanged.
8. THE Practice_HUD SHALL display for each Tree and Branch the number of words in its Candidate_Set.
9. WHEN the player edits the Eliminated_Letters or Known_Positions of a Tree or Branch, THE Practice_HUD SHALL recompute only the Candidate_Set of that Tree or Branch and the Branches that descend from it.

### Requirement 6: Letter Elimination

**User Story:** As a solo player, I want to eliminate letters from each tree, so that I can explore what-if scenarios.

#### Acceptance Criteria

1. THE Practice_HUD SHALL display an Elimination_List below each Tree and each Branch.
2. THE Elimination_List SHALL be scrollable when its content exceeds its visible area.
3. THE Elimination_List SHALL include a text box for adding letters to eliminate.
4. WHEN the player enters one or more letters from a to z in the text box and confirms, THE Practice_HUD SHALL add each letter to the Eliminated_Letters of that Tree or Branch and remove all Dictionary words containing those letters from its Candidate_Set.
5. WHEN the player removes a letter from the Elimination_List, THE Practice_HUD SHALL restore that letter and recompute the Candidate_Set.
6. IF the player enters a character that is not a letter from a to z, THEN THE Practice_HUD SHALL ignore that character and keep the text box open.
7. IF the player enters a letter that is already in the Eliminated_Letters, THEN THE Practice_HUD SHALL keep a single entry for that letter.
8. IF the player eliminates a letter that is a Known_Position letter in the same Tree or Branch, THEN THE Practice_HUD SHALL display a conflict message and keep the existing Eliminated_Letters unchanged.

### Requirement 7: Advanced Known Positions

**User Story:** As a solo player, I want to specify where letters are in the word, so that I can model partial knowledge.

#### Acceptance Criteria

1. THE Elimination_List SHALL include an Advanced button for each Tree and Branch.
2. WHEN the player presses the Advanced button, THE Practice_HUD SHALL open the Advanced_Dialog for that Tree or Branch.
3. WHEN the player assigns a letter to position 1 to 5 in the Advanced_Dialog and confirms, THE Practice_HUD SHALL add the letter at that position as a Known_Position and restrict the Candidate_Set to words with that letter at that position.
4. WHEN the player assigns a letter as present but excludes a position in the Advanced_Dialog and confirms, THE Practice_HUD SHALL restrict the Candidate_Set to words that contain the letter and do not have it at that position.
5. IF the player assigns two different letters to the same position, THEN THE Advanced_Dialog SHALL display an error and keep the confirm action disabled.
6. WHEN the player cancels the Advanced_Dialog, THE Practice_HUD SHALL discard the unconfirmed changes.

### Requirement 8: Room Creation and Invitation

**User Story:** As a host, I want to create a private room and invite friends with a link, so that we can play together.

#### Acceptance Criteria

1. WHEN the Host confirms the Setup_Screen, THE Game SHALL create a Room with a unique, unguessable invite link.
2. THE Game SHALL display a copy-link button to the Host in the Room lobby.
3. WHEN the Host presses the copy-link button, THE Game SHALL copy the invite link to the clipboard and display a confirmation.
4. WHEN a player opens a valid invite link and enters a display name, THE Game SHALL add the player to the Room lobby.
5. IF a player opens an invite link for a Room that does not exist or has ended, THEN THE Game SHALL display a message stating that the Room is unavailable.
6. IF a player enters a display name that is empty or already used in the Room, THEN THE Game SHALL reject the name and prompt for a different name.
7. IF the number of Players in a Room is at the Room's maximum of 8, THEN THE Game SHALL reject additional join attempts with a message stating that the Room is full.
8. WHEN the Host starts the game with at least 2 Players in the lobby, THE Game SHALL assign Seats and turn order and begin the first Round.
9. IF the Host attempts to start the game with fewer than 2 Players, THEN THE Game SHALL display a message stating that at least 2 Players are required.

### Requirement 9: Host Setup Options

**User Story:** As a host, I want to choose whether the practice HUD is available in party games, so that I can set the difficulty for the room.

#### Acceptance Criteria

1. THE Setup_Screen SHALL display a toggle to include or exclude the Practice_HUD in Party_Mode.
2. WHERE the Host includes the Practice_HUD, THE Game SHALL display the Practice_HUD to every Player in the Room.
3. WHERE the Host excludes the Practice_HUD, THE Game SHALL hide the Practice_HUD from every Player in the Room.
4. WHILE the game in a Room is in progress, THE Game SHALL keep the Practice_HUD setting fixed.
5. WHERE the Practice_HUD is included, THE Practice_HUD SHALL compute its Candidate_Set from the information visible to that Player.

### Requirement 10: Poker Table Layout

**User Story:** As a player, I want to see everyone seated around a poker table, so that the game feels like a social table game.

#### Acceptance Criteria

1. THE Poker_Table SHALL be displayed with a vertical orientation.
2. THE Poker_Table SHALL place each Player at a Seat around the table according to the Player's position in the turn order.
3. THE Poker_Table SHALL display each Player's display name at the Player's Seat.
4. THE Poker_Table SHALL display each Player's Mini_Board at the Player's Seat, showing Tile_Colors of the Player's current Board.
5. WHEN a Player's Board changes, THE Poker_Table SHALL update that Player's Mini_Board for all Players within 1 second.
6. THE Poker_Table SHALL display the Active_Player's Board in the center of the table.
7. THE Poker_Table SHALL display the Spotlight on the Active_Player's Seat.
8. WHEN the Active_Player changes, THE Poker_Table SHALL move the Spotlight to the new Active_Player and replace the center Board with the new Active_Player's Board.
9. WHEN a Player disconnects, THE Poker_Table SHALL mark that Player's Seat as disconnected.
10. WHEN a Player becomes an Eliminated_Player, THE Poker_Table SHALL mark that Player's Seat as eliminated.

### Requirement 11: Turn Flow and Secret Words

**User Story:** As a player, I want clear turn rules, so that the game is fair and easy to follow.

#### Acceptance Criteria

1. THE Game SHALL give each Player a separate Secret_Word at the start of each Round, selected from the Dictionary.
2. WHILE a Player is the Active_Player, THE Game SHALL accept Guesses only from that Player.
3. WHEN the Active_Player submits a valid Guess, THE Game SHALL apply the Guess to that Player's Board and then advance the turn to the next Player in turn order.
4. WHEN the Active_Player's Board is won or lost, THE Game SHALL mark that Player's Board as complete for the Round.
5. WHEN the Board of every Player who is not an Eliminated_Player is complete or has 6 Guesses, THE Game SHALL end the Round and display the results.
6. WHILE the Active_Player has not submitted a Guess, THE Game SHALL display the remaining Turn_Timer, starting at 60 seconds, to all Players.
7. IF the Turn_Timer reaches zero and the Active_Player has a queued Pre_Move or Conditional_Move, THEN THE Game SHALL submit that move for the Active_Player.
8. IF the Turn_Timer reaches zero and the Active_Player has no queued Pre_Move or Conditional_Move, THEN THE Game SHALL keep the Active_Player's turn open and draw down the Active_Player's Time_Bank as specified in Requirement 18.
9. WHEN a Round ends, THE Game SHALL start the next Round after the Host confirms.
10. WHEN a Round starts, THE Game SHALL exclude each Eliminated_Player from the turn order of that Round.

### Requirement 12: Information Visibility

**User Story:** As a spectating player, I want to see the colors on the active player's guesses but only some letters, so that I must reason about the word.

#### Acceptance Criteria

1. WHEN the Active_Player submits a Guess, THE Game SHALL show the Tile_Color of every tile to all Players.
2. THE Game SHALL show the letters of the Active_Player's Guess to the Active_Player at all times.
3. WHILE a Player is not the Active_Player, THE Game SHALL display to that Player only the letters of the Active_Player's tiles that are in the Active_Player's Revealed_Letters, and display the remaining tiles as color only.
4. WHEN a tile contains a letter in the Active_Player's Revealed_Letters, THE Game SHALL display that letter and its Tile_Color to all non-active Players.
5. WHERE a Guess contains a letter in the Active_Player's Revealed_Letters at any position, THE Game SHALL reveal that letter at every position it occupies in the Guess to non-active Players.
6. THE Game SHALL deliver unrevealed letters of a Guess only to the Active_Player's client and the Game server, and not to other Players' clients.

### Requirement 13: Revealed Letters Across Rounds

**User Story:** As a player, I want the letters revealed on my board to come from my own earlier play, so that each round offers new information that depends on how I played.

#### Acceptance Criteria

1. WHEN the first Round starts, THE Game SHALL set the Revealed_Letters of every Player to R, L, S, T, N, and E.
2. WHEN a subsequent Round starts, THE Game SHALL set the Revealed_Letters of each Player to the distinct letters of that same Player's own First_Guess in the previous Round.
3. IF a Player submitted no Guess in the previous Round, THEN THE Game SHALL set that Player's Revealed_Letters for the current Round to R, L, S, T, N, and E.
4. IF the Revealed_Letters set for a Player under criterion 2 do not contain the letter E, THEN THE Game SHALL add E to that Player's Revealed_Letters for the current Round and grant no Flip_Reveal for that Player's First_Guess.
5. WHERE the Revealed_Letters set for the Active_Player under criterion 2 or 3 contain the letter E, WHEN the Active_Player submits the Active_Player's First_Guess in the Round, THE Game SHALL grant one Flip_Reveal to the next Player in turn order who is not an Eliminated_Player.
6. WHEN a Player with a Flip_Reveal selects one unrevealed tile of the preceding Player's First_Guess, THE Game SHALL add the letter of that tile to the preceding Player's Revealed_Letters for the current Round, display that letter to all Players, and consume the Flip_Reveal.
7. WHEN the Player with a Flip_Reveal submits a Guess, THE Game SHALL discard the Flip_Reveal if the Player has not used it.
8. IF a Player attempts to use a Flip_Reveal that the Player has not been granted or has already consumed or discarded, THEN THE Game SHALL reject the action.
9. THE Game SHALL derive the Revealed_Letters of a Player only from that Player's own Guesses and from Flip_Reveal actions on that Player's First_Guess, and not from the Guesses of the preceding Player.
### Requirement 14: Pre-Moves

**User Story:** As a player waiting for my turn, I want to queue a guess in advance, so that the game moves faster.

#### Acceptance Criteria

1. WHILE a Player is not the Active_Player, THE Game SHALL allow that Player to queue one Pre_Move.
2. WHEN a Player queues a Pre_Move, THE Game SHALL accept the Pre_Move only if the word is in the Dictionary.
3. WHEN the turn of a Player with a queued Pre_Move starts, THE Game SHALL submit the Pre_Move as that Player's Guess within 1 second.
4. WHEN a Player cancels a queued Pre_Move before the Player's turn starts, THE Game SHALL discard the Pre_Move.
5. THE Game SHALL keep each Player's queued Pre_Moves hidden from all other Players.
6. WHEN a Pre_Move is submitted or discarded, THE Game SHALL remove the Pre_Move from the Player's queue.
7. WHILE a Player is an Eliminated_Player, THE Game SHALL reject attempts by that Player to queue a Pre_Move.

### Requirement 15: Conditional Moves

**User Story:** As a player, I want to say what I will guess based on what the previous player reveals, so that I can plan ahead.

#### Acceptance Criteria

1. WHILE a Player is not the Active_Player, THE Game SHALL allow that Player to open the Condition_Grid.
2. WHEN the Player opens the Condition_Grid, THE Game SHALL display the preceding Player's Board on the grid.
3. WHEN the Player enters a letter and assigns a Tile_Color to a tile of the Condition_Grid, THE Game SHALL record that tile requirement as part of the condition.
4. WHEN the Player enters a Guess in the Condition_Grid and confirms, THE Game SHALL save the condition and the Guess as a Conditional_Move.
5. THE Game SHALL allow a Player to queue multiple Conditional_Moves in priority order.
6. WHEN the Player's turn starts, THE Game SHALL evaluate the Conditional_Moves in priority order against the preceding Player's visible Board and submit the Guess of the first Conditional_Move whose condition is met.
7. THE Game SHALL evaluate a tile requirement that names a letter only against tiles that are visible to the Player as a Revealed_Letter or flipped letter, and evaluate a tile requirement that names only a color against the visible Tile_Color.
8. IF no Conditional_Move condition is met when the Player's turn starts, THEN THE Game SHALL use the Player's queued Pre_Move when one exists and otherwise let the Player choose a Guess manually.
9. IF the Guess of a matched Conditional_Move is not in the Dictionary, THEN THE Game SHALL reject the Conditional_Move when it is created.
10. WHEN a Conditional_Move is submitted or the Player cancels it, THE Game SHALL remove the Conditional_Move from the Player's queue.
11. THE Game SHALL keep each Player's queued Conditional_Moves hidden from all other Players.
12. WHILE a Player is an Eliminated_Player, THE Game SHALL reject attempts by that Player to queue a Conditional_Move.

### Requirement 16: Real-Time Synchronization and Connection Handling

**User Story:** As a player, I want the shared table to stay in sync, so that everyone sees the same game.

#### Acceptance Criteria

1. THE Game SHALL synchronize Room state among all Players, including turn order, Active_Player, Mini_Boards, and Revealed_Letters.
2. WHEN a Player reconnects to a Room within 120 seconds of disconnecting, THE Game SHALL restore that Player's Seat, Board, queued moves, and remaining Time_Bank.
3. IF a Player remains disconnected for more than 120 seconds, THEN THE Game SHALL skip that Player's turns until the Player reconnects.
4. IF the Host disconnects for more than 120 seconds, THEN THE Game SHALL transfer the Host role to the Player who has the earliest Seat among connected Players.
5. WHEN a Room has no connected Players for 10 minutes, THE Game SHALL end the Room and invalidate its invite link.
6. THE Game SHALL validate every Guess, Pre_Move, Conditional_Move, and Flip_Reveal on the Game server before applying the action.

### Requirement 17: Candidate Filtering Correctness

**User Story:** As a player, I want the HUD's remaining-word list to be exactly right, so that I can trust my practice.

#### Acceptance Criteria

1. FOR ALL Secret_Words in the Dictionary and all Guess sequences, THE Practice_HUD SHALL include the Secret_Word in the Candidate_Set after the Tile_Colors of those Guesses are applied.
2. FOR ALL Guesses and Candidate_Sets, applying the same Tile_Colors to the Candidate_Set twice SHALL produce the same Candidate_Set as applying them once.
3. FOR ALL Guess sequences, applying the Guess sequence in any order SHALL produce the same Candidate_Set.
4. FOR ALL Guesses and Secret_Words, THE Game SHALL produce the same Tile_Colors from the Board feedback function as the Practice_HUD feedback function.
5. FOR ALL Tile_Color patterns, parsing a serialized Conditional_Move and then serializing it and parsing it again SHALL produce an equivalent Conditional_Move (round-trip property).
6. THE Game SHALL provide a serializer that converts a Room invite link payload and Conditional_Move definitions into a transmittable text form, and a parser that restores them.

### Requirement 18: Time Bank and Elimination

**User Story:** As a player, I want a reserve of thinking time, and a clear penalty and way back in if I run out, so that slow play cannot stall the table.

#### Acceptance Criteria

1. WHEN a Room is created, THE Game SHALL give every Player a Time_Bank of 213 seconds.
2. THE Game SHALL keep each Player's Time_Bank across Rounds without replenishing the Time_Bank between Rounds.
3. WHILE the Turn_Timer of the Active_Player is at zero and the Active_Player has not submitted a Guess, THE Game SHALL reduce the Active_Player's Time_Bank by 1 second for each second elapsed.
4. WHILE the Turn_Timer of the Active_Player is above zero, THE Game SHALL leave the Active_Player's Time_Bank unchanged.
5. WHEN the Active_Player submits a Guess, THE Game SHALL stop reducing the Active_Player's Time_Bank and keep the remaining value without refunding consumed time.
6. THE Game SHALL display every Player's remaining Time_Bank, in minutes and seconds, at that Player's Seat to all Players.
7. WHILE a Player is the Active_Player and the Turn_Timer is at zero, THE Game SHALL display that Player's remaining Time_Bank as a highlighted countdown to all Players.
8. THE Game SHALL update each displayed Time_Bank at least once per second.
9. WHILE the Active_Player is disconnected and the Active_Player's turn is open, THE Game SHALL continue to apply criteria 3 and 5 to the Active_Player's Time_Bank.
10. WHEN the Time_Bank of the Active_Player reaches zero, THE Game SHALL mark that Player as an Eliminated_Player, mark that Player's Board for the current Round as lost, and advance the turn to the next Player in turn order who is not an Eliminated_Player.
11. WHEN a Player becomes an Eliminated_Player, THE Game SHALL discard all Pre_Moves and Conditional_Moves queued by that Player.
12. WHILE a Player is an Eliminated_Player, THE Game SHALL keep that Player's Seat on the Poker_Table, display that Player's Seat as eliminated, and skip that Player in the turn order.
13. WHILE a Player is an Eliminated_Player, THE Game SHALL let that Player view the Poker_Table and the Active_Player's Board with the same visibility as a non-active Player and reject Guesses from that Player.
14. WHILE a Player is an Eliminated_Player, THE Game SHALL display the Rejoin_Button to that Player and hide the Rejoin_Button from all other Players.
15. WHEN an Eliminated_Player presses the Rejoin_Button, THE Game SHALL mark that Player as waiting to rejoin and display the waiting state to that Player.
16. WHEN the next Round starts, THE Game SHALL return each Player who is waiting to rejoin to the game with the Player's original Seat position, a new Secret_Word, and a reset Time_Bank of 213 seconds.
17. IF a Player presses the Rejoin_Button while that Player is not an Eliminated_Player, THEN THE Game SHALL reject the action.
18. IF every Player in the Room is an Eliminated_Player, THEN THE Game SHALL end the Round and display the results.
19. THE Game SHALL apply Time_Bank reduction, elimination, and rejoin on the Game server.