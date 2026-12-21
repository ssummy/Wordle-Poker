import { useEffect, useState } from 'react';
import { parseDictionary } from '@wordle/shared';

export type DictionaryState =
  | { status: 'loading' }
  /** `words` are the possible answers; `allowed` is every valid guess (answers plus guesses.txt). */
  | { status: 'ready'; words: string[]; allowed: Set<string> }
  | { status: 'error'; message: string };

async function loadList(url: string, label: string): Promise<string[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${label} (HTTP ${res.status}).`);
  const { words, warnings } = parseDictionary(await res.text());
  for (const w of warnings) console.warn(w);
  if (words.length === 0) throw new Error(`${label} is empty or invalid.`);
  return words;
}

/** Fetches answers.txt and guesses.txt. Skipped lines are logged as console warnings (Req 1.3). */
export async function loadDictionary(): Promise<{ words: string[]; allowed: Set<string> }> {
  const [words, extra] = await Promise.all([loadList('/answers.txt', 'the answer list'), loadList('/guesses.txt', 'the guess list')]);
  return { words, allowed: new Set([...words, ...extra]) };
}

/** Loads the Dictionary once on mount (Req 1.1). */
export function useDictionary(): DictionaryState {
  const [state, setState] = useState<DictionaryState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    loadDictionary().then(
      (d) => !cancelled && setState({ status: 'ready', ...d }),
      (e: unknown) =>
        !cancelled &&
        setState({
          status: 'error',
          message: e instanceof Error ? e.message : 'Could not load the word list.',
        }),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}