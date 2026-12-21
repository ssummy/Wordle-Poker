import { useCallback, useState } from 'react';
import { addBoardGuessToAll, addGuess, addTree, newBoard, pickSecret, type Forest } from '@wordle/shared';
import { Board } from './Board';
import { Keyboard, letterStatuses } from './Keyboard';
import { PracticeHUD } from './hud';

export interface SoloScreenProps {
  dictionary: string[];
  allowed: ReadonlySet<string>;
}

/** Solo_Mode: Board, Keyboard and Practice_HUD (right of the Board) on the shared core. */
export function SoloScreen({ dictionary, allowed }: SoloScreenProps) {
  const [board, setBoard] = useState(() => newBoard(pickSecret(dictionary)));
  const [current, setCurrent] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [forest, setForest] = useState<Forest>(() => addTree(dictionary, [], []));

  const complete = board.state !== 'playing';

  const onLetter = useCallback(
    (l: string) => {
      setMessage(null);
      setCurrent((c) => (c.length < 5 ? c + l : c));
    },
    [],
  );
  const onBackspace = useCallback(() => {
    setMessage(null);
    setCurrent((c) => c.slice(0, -1));
  }, []);
  const onEnter = useCallback(() => {
    const r = addGuess(board, current, allowed);
    if (!r.ok) {
      setMessage(r.error.message);
      return;
    }
    const g = r.value.guesses[r.value.guesses.length - 1];
    setBoard(r.value);
    setCurrent('');
    setMessage(null);
    setForest((f) => addBoardGuessToAll(dictionary, f, g));
  }, [board, current, dictionary, allowed]);

  const newGame = () => {
    setBoard(newBoard(pickSecret(dictionary)));
    setCurrent('');
    setMessage(null);
    setForest(addTree(dictionary, [], []));
  };

  return (
    <main className="solo-screen" style={{ display: 'flex', gap: 24, alignItems: 'flex-start', padding: 16 }}>
      <section style={{ textAlign: 'center' }}>
        <Board guesses={board.guesses} current={current} state={board.state} secret={board.secret} message={message} />
        <Keyboard
          onLetter={onLetter}
          onEnter={onEnter}
          onBackspace={onBackspace}
          statuses={letterStatuses(board.guesses)}
          disabled={complete}
        />
        {complete && (
          <p>
            <button type="button" onClick={newGame}>
              New game
            </button>
          </p>
        )}
      </section>
      <PracticeHUD dictionary={dictionary} allowed={allowed} forest={forest} onChange={setForest} boardGuesses={board.guesses} />
    </main>
  );
}
