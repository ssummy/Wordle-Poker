import type { Pie } from './types';

/**
 * Largest-remainder rounding to whole percentages (Req 4.5).
 * Returns integers, one per count, that sum to exactly 100 when total > 0.
 * Ties on the remainder go to the earlier index.
 */
export function largestRemainderPercentages(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) return counts.map(() => 0);
  // Integer arithmetic avoids floating point error: exact share is counts[i]*100/total.
  const floors = counts.map((c) => Math.floor((c * 100) / total));
  const remainders = counts.map((c, i) => ({ i, r: (c * 100) % total }));
  let leftover = 100 - floors.reduce((a, b) => a + b, 0);
  remainders.sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of remainders) {
    if (leftover <= 0) break;
    floors[i] += 1;
    leftover -= 1;
  }
  return floors;
}

/**
 * Letter_Pie statistics for each letter of `word` over `candidateSet` (Req 4.2-4.6).
 * For letter ch at index i: grey = candidates without ch, green = ch at i,
 * yellow = ch elsewhere. Returns null when the candidate set is empty.
 * Displayed percentages use largest-remainder rounding and sum to 100.
 */
export function pies(word: string, candidateSet: string[]): Pie[] | null {
  if (candidateSet.length === 0) return null;
  const result: Pie[] = [];
  for (let i = 0; i < word.length; i++) {
    const ch = word[i].toLowerCase();
    let grey = 0;
    let yellow = 0;
    let green = 0;
    for (const w of candidateSet) {
      if (w[i] === ch) green++;
      else if (w.includes(ch)) yellow++;
      else grey++;
    }
    const [pg, py, pn] = largestRemainderPercentages([grey, yellow, green]);
    result.push({ grey: pg, yellow: py, green: pn, counts: { grey, yellow, green } });
  }
  return result;
}
