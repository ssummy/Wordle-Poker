import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** Path to the project-root answers.txt (Req 1.1). */
export const ANSWERS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'answers.txt');

/** Reads the raw text of answers.txt. Throws if the file cannot be read; callers must refuse to start. */
export function readAnswersText(file: string = ANSWERS_PATH): string {
  return readFileSync(file, 'utf8');
}

/** Path to the project-root guesses.txt: extra valid guesses that are never secrets. */
export const GUESSES_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'guesses.txt');
export function readGuessesText(file: string = GUESSES_PATH): string {
  return readFileSync(file, 'utf8');
}
