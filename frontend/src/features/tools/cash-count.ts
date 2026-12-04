import {
  type CashPieces,
  DENOMINATIONS,
  type Denomination,
  PIECES_MAX_DIGITS,
  piecesTotal,
} from '@depadmin/shared';

// The denominations and the sums are shared with the API (phase 38), which checks the same
// pieces when a count is saved; here are the form's strings.

export { DENOMINATIONS, type Denomination, PIECES_MAX_DIGITS };

/** What is typed in a field, kept to digits: "12", "" (nothing yet), never "1.5" or "-2". */
export function piecesInput(text: string): string {
  return text.replace(/\D/g, '').slice(0, PIECES_MAX_DIGITS);
}

/** How many pieces a field holds; blank is none. */
export function piecesOf(text: string | undefined): number {
  return text ? Number(text) : 0;
}

/** The pieces typed per denomination, by its id. */
export type CashCount = Readonly<Record<string, string>>;

/** The fields as the API takes them: only the denominations with pieces. */
export function piecesFrom(count: CashCount): CashPieces {
  const pieces: Record<string, number> = {};
  for (const { id } of DENOMINATIONS) {
    const counted = piecesOf(count[id]);
    if (counted) pieces[id] = counted;
  }
  return pieces;
}

/** A saved count back in the fields. */
export function countFrom(pieces: CashPieces): CashCount {
  return Object.fromEntries(Object.entries(pieces).map(([id, count]) => [id, String(count)]));
}

/** What the pieces of one denomination add up to, in centavos. */
export function subtotalOf(denomination: Denomination, count: CashCount): number {
  return denomination.value * piecesOf(count[denomination.id]);
}

/** What every piece counted adds up to, in centavos; only `kind`, if given. */
export function totalOf(count: CashCount, kind?: Denomination['kind']): number {
  return piecesTotal(piecesFrom(count), kind);
}

/** The count against the book's cash: «Cuadra», «Sobran $120.00» or «Faltan $120.00». */
export function differenceOf(
  total: number,
  cash: number,
): { kind: 'EVEN' | 'OVER' | 'SHORT'; amount: number } {
  const difference = total - cash;
  if (difference === 0) return { kind: 'EVEN', amount: 0 };
  return { kind: difference > 0 ? 'OVER' : 'SHORT', amount: Math.abs(difference) };
}

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** How a denomination is written: "$1,000", "$20" or "50¢". */
export function denominationLabel({ value }: Denomination): string {
  return value < 100 ? `${value}¢` : pesos.format(value / 100).replace(/\.00$/, '');
}
