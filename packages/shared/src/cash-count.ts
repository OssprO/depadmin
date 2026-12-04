import { z } from 'zod';

// The cash counter (phase 15, phase 38): pieces per bill and coin, plus what is in the
// administrator's own account, compared with the book's cash. The app and the API add them
// up the same way, in centavos.

/** A bill or a coin in circulation in Mexico, worth `value` centavos. */
export interface Denomination {
  readonly id: string;
  readonly kind: 'BILL' | 'COIN';
  readonly value: number;
}

const bill = (pesos: number): Denomination => ({
  id: `bill-${pesos}`,
  kind: 'BILL',
  value: pesos * 100,
});
const coin = (centavos: number): Denomination => ({
  id: `coin-${centavos}`,
  kind: 'COIN',
  value: centavos,
});

/** Bills, then coins, each from the largest. Coins under 50¢ are left out. */
export const DENOMINATIONS: readonly Denomination[] = [
  bill(1000),
  bill(500),
  bill(200),
  bill(100),
  bill(50),
  bill(20),
  coin(2000),
  coin(1000),
  coin(500),
  coin(200),
  coin(100),
  coin(50),
];

/** Enough for any count of the building's cash, short enough for the field. */
export const PIECES_MAX_DIGITS = 5;
export const PIECES_MAX = 10 ** PIECES_MAX_DIGITS - 1;

/** What the administrator's account may hold, in centavos: $9,999,999.99, as a form allows. */
export const ACCOUNT_MAX = 999_999_999;

/** How many pieces of each denomination, by its id; one missing is none. */
export type CashPieces = Readonly<Record<string, number>>;

/** What the pieces add up to, in centavos; only `kind`, if given. */
export function piecesTotal(pieces: CashPieces, kind?: Denomination['kind']): number {
  return DENOMINATIONS.filter((denomination) => !kind || denomination.kind === kind).reduce(
    (total, denomination) => total + denomination.value * (pieces[denomination.id] ?? 0),
    0,
  );
}

/** The count's total: the pieces plus the administrator's account. */
export function cashCountTotal(pieces: CashPieces, account: number): number {
  return piecesTotal(pieces) + account;
}

const DENOMINATION_IDS = new Set(DENOMINATIONS.map((denomination) => denomination.id));

const piecesSchema = z
  .record(z.string(), z.number().int().min(0).max(PIECES_MAX))
  .refine((pieces) => Object.keys(pieces).every((id) => DENOMINATION_IDS.has(id)), {
    message: 'Unknown denomination',
  });

/** `PUT /api/tools/cash-count`: the count to keep. Only an owner keeps one. */
export const saveCashCountRequestSchema = z.object({
  pieces: piecesSchema,
  /** In the administrator's own account, in centavos. */
  account: z.number().int().min(0).max(ACCOUNT_MAX),
});
export type SaveCashCountRequest = z.infer<typeof saveCashCountRequestSchema>;

export const savedCashCountSchema = z.object({
  /** Only the denominations with pieces. */
  pieces: z.record(z.string(), z.number().int()),
  account: z.number().int(),
  /** The book's cash when it was saved; null before the books started. */
  cashAtSave: z.number().int().nullable(),
  savedAt: z.iso.datetime(),
});
export type SavedCashCount = z.infer<typeof savedCashCountSchema>;

/** `GET /api/tools/cash-count`: the caller's own, the last one kept, if any. */
export const cashCountResponseSchema = z.object({ saved: savedCashCountSchema.nullable() });
export type CashCountResponse = z.infer<typeof cashCountResponseSchema>;
