import { describe, expect, it } from 'vitest';
import { rateChangeParamsSchema } from './rates.js';

describe('rate contracts', () => {
  it('names a change by its rate and month', () => {
    expect(
      rateChangeParamsSchema.safeParse({ rate: 'garbageWeekly', from: '2027-01' }).success,
    ).toBe(true);
    expect(
      rateChangeParamsSchema.safeParse({ rate: 'garbageWeekly', from: '2027-1' }).success,
    ).toBe(false);
  });
});
