import type { PlayerStats, StatLine } from './types';

export function emptyStats(): PlayerStats {
  return {
    guesses: 0,
    wordsEliminated: 0,
    wins: 0,
    remainingAtWinTotal: 0,
    green: 0,
    yellow: 0,
    grey: 0,
    faceUpTiles: 0,
    rounds: 0,
  };
}

interface Metric {
  key: string;
  label: string;
  get: (s: PlayerStats) => number | null;
}

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/** Every tracked stat, in display order. Awards go to the highest and lowest Player in each. */
export const METRICS: readonly Metric[] = [
  { key: 'avgEliminatedPerGuess', label: 'Average Words Eliminated Per Guess', get: (s) => ratio(s.wordsEliminated, s.guesses) },
  { key: 'totalEliminated', label: 'Total Words Eliminated', get: (s) => (s.guesses > 0 ? s.wordsEliminated : null) },
  { key: 'avgRemainingAtWin', label: 'Average Words Remaining At Winning Guess', get: (s) => ratio(s.remainingAtWinTotal, s.wins) },
  { key: 'green', label: 'Green Squares', get: (s) => (s.rounds > 0 ? s.green : null) },
  { key: 'yellow', label: 'Yellow Squares', get: (s) => (s.rounds > 0 ? s.yellow : null) },
  { key: 'grey', label: 'Grey Squares', get: (s) => (s.rounds > 0 ? s.grey : null) },
  { key: 'faceUp', label: 'Face Up Letters', get: (s) => (s.rounds > 0 ? s.faceUpTiles : null) },
  { key: 'avgGuessesPerRound', label: 'Average Guesses Per Round', get: (s) => ratio(s.guesses, s.rounds) },
];

/** The viewer's stats as display lines. */
export function metricValues(stats: PlayerStats): StatLine[] {
  return METRICS.map((m) => ({ key: m.key, label: m.label, value: m.get(stats) }));
}

const EPS = 1e-9;

/**
 * "Highest X" goes to the Player(s) with the largest value in a stat and "Lowest X" to those with the
 * smallest. A stat gives no awards unless at least two Players have data and they are not all equal.
 */
export function computeAwards(players: readonly { id: string; stats: PlayerStats }[]): Record<string, string[]> {
  const awards: Record<string, string[]> = {};
  for (const p of players) awards[p.id] = [];
  for (const m of METRICS) {
    const rows = players
      .map((p) => ({ id: p.id, value: m.get(p.stats) }))
      .filter((r): r is { id: string; value: number } => r.value !== null);
    if (rows.length < 2) continue;
    const max = Math.max(...rows.map((r) => r.value));
    const min = Math.min(...rows.map((r) => r.value));
    if (max - min < EPS) continue;
    for (const r of rows) {
      if (Math.abs(r.value - max) < EPS) awards[r.id].push('Highest ' + m.label);
      if (Math.abs(r.value - min) < EPS) awards[r.id].push('Lowest ' + m.label);
    }
  }
  return awards;
}