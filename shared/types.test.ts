import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { Pattern, ConditionalMove } from './types';

describe('project setup', () => {
  it('compiles shared types and runs fast-check', () => {
    const p: Pattern = ['green', 'grey', 'yellow', 'grey', 'grey'];
    const m: ConditionalMove = { id: '1', requirements: [{ position: 0, color: 'green' }], guess: 'crane' };
    expect(p).toHaveLength(5);
    expect(m.guess).toBe('crane');
    fc.assert(fc.property(fc.integer(), (n) => n + 0 === n), { numRuns: 100 });
  });
});
