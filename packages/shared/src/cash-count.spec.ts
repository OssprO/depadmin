import { describe, expect, it } from 'vitest';
import {
  cashCountTotal,
  DENOMINATIONS,
  PIECES_MAX,
  piecesTotal,
  saveCashCountRequestSchema,
} from './cash-count.js';

describe('the cash count (phase 38)', () => {
  it('adds the pieces and the administrator’s account in centavos', () => {
    const pieces = { 'bill-1000': 2, 'bill-20': 3, 'coin-50': 5 };
    expect(piecesTotal(pieces)).toBe(200000 + 6000 + 250);
    expect(piecesTotal(pieces, 'COIN')).toBe(250);
    expect(cashCountTotal(pieces, 123456)).toBe(206250 + 123456);
    expect(DENOMINATIONS).toHaveLength(12);
  });

  it('takes only the counter’s denominations, in whole pieces up to five digits', () => {
    const valid = { pieces: { 'bill-500': PIECES_MAX }, account: 0 };
    expect(saveCashCountRequestSchema.safeParse(valid).success).toBe(true);
    for (const pieces of [{ 'bill-3': 1 }, { 'bill-500': PIECES_MAX + 1 }, { 'coin-50': 1.5 }]) {
      expect(saveCashCountRequestSchema.safeParse({ pieces, account: 0 }).success).toBe(false);
    }
    expect(saveCashCountRequestSchema.safeParse({ pieces: {}, account: -1 }).success).toBe(false);
  });
});
