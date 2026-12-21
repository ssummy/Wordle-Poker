import { describe, expect, it } from 'vitest';
import { computeAwards, emptyStats, metricValues } from './stats';

const withStats = (id: string, patch: Partial<ReturnType<typeof emptyStats>>) => ({ id, stats: { ...emptyStats(), ...patch } });

describe('computeAwards', () => {
  it('gives Highest and Lowest awards to the extremes of each stat', () => {
    const awards = computeAwards([
      withStats('a', { guesses: 4, wordsEliminated: 400, rounds: 1, green: 10, yellow: 2, grey: 8, faceUpTiles: 5 }),
      withStats('b', { guesses: 6, wordsEliminated: 300, rounds: 1, green: 6, yellow: 6, grey: 18, faceUpTiles: 9 }),
    ]);
    expect(awards.a).toContain('Highest Total Words Eliminated');
    expect(awards.a).toContain('Highest Green Squares');
    expect(awards.a).toContain('Lowest Grey Squares');
    expect(awards.b).toContain('Highest Grey Squares');
    expect(awards.b).toContain('Lowest Green Squares');
    expect(awards.b).toContain('Highest Face Up Letters');
    expect(awards.a).toContain('Lowest Average Guesses Per Round');
  });

  it('gives no award when everyone is tied or only one Player has data', () => {
    const tied = computeAwards([withStats('a', { guesses: 2, rounds: 1 }), withStats('b', { guesses: 2, rounds: 1 })]);
    expect(tied.a.filter((x) => x.includes('Guesses Per Round'))).toEqual([]);
    const lone = computeAwards([withStats('a', { wins: 1, remainingAtWinTotal: 3, guesses: 1, rounds: 1 }), withStats('b', { guesses: 1, rounds: 1 })]);
    expect(lone.a.filter((x) => x.includes('Remaining At Winning'))).toEqual([]);
  });
});

describe('metricValues', () => {
  it('derives averages and reports null with no data', () => {
    const lines = metricValues({ ...emptyStats(), guesses: 4, wordsEliminated: 100, rounds: 2, wins: 1, remainingAtWinTotal: 6 });
    const by = Object.fromEntries(lines.map((l) => [l.key, l.value]));
    expect(by.avgEliminatedPerGuess).toBe(25);
    expect(by.avgGuessesPerRound).toBe(2);
    expect(by.avgRemainingAtWin).toBe(6);
    expect(metricValues(emptyStats()).every((l) => l.value === null)).toBe(true);
  });
});