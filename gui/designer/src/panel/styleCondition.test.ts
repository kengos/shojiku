// Tests for styleCondition.ts: which text direction meets a key's condition.

import { describe, expect, it } from 'vitest';
import { conditionHolds } from './styleCondition';

describe('a key’s condition', () => {
  it('is met by the text direction it names, and by one that is not known', () => {
    const only = { writingMode: 'vertical_rl' } as const;
    const never = { writingMode: 'horizontal_tb' } as const;
    const met = [true, false, undefined].map((vertical) => [
      conditionHolds(undefined, vertical),
      conditionHolds(only, vertical),
      conditionHolds(never, vertical),
    ]);
    expect(met).toEqual([
      [true, true, false],
      [true, false, true],
      [true, true, true],
    ]);
  });
});
