import {
  capitalized,
  type LocalDate,
  type Money,
  monthsText,
  type PaymentMethod,
} from '../../../../shared-kernel/index.js';
import type { AuditActor } from '../../../audit/application/index.js';
import type {
  ChargeStatus,
  ChargeType,
  PaymentCoverage,
} from '../../../billing/application/index.js';
import type { Balance } from '../../application/index.js';
import { money, monthName, monthTitle } from './format.js';

// The text of a payment's receipt and of a depto's account statement, in the report's
// style: uppercase, and only characters the standard PDF fonts draw (WinAnsi).

/** "FOLIO 0042". */
export const folioText = (folio: number): string => `FOLIO ${String(folio).padStart(4, '0')}`;

/** "3 DE OCTUBRE DE 2026". */
export const longDate = (date: LocalDate): string =>
  `${date.day} DE ${monthName(date.yearMonth)} DE ${date.year}`;

/** "CUOTA OCTUBRE 2026", "MULTA NOVIEMBRE 2026". */
export const chargeText = (type: ChargeType, month: LocalDate['yearMonth']): string =>
  `${type === 'SHIFT_SKIP_PENALTY' ? 'MULTA POR NO TOMAR EL TURNO' : 'CUOTA'} ${monthTitle(month)}`;

/** One charge a payment covered; "ABONO A …" when it left part of it owed. */
/**
 * One charge a payment covered: «ABONO A …» when it left part of it owed, «LIQUIDA …» when
 * it paid what an earlier payment had left of it, else just the charge.
 */
export function coverageText(
  { type, month, settles, amount }: PaymentCoverage,
  charged: Money = amount,
): string {
  if (!settles) return `ABONO A ${chargeText(type, month)}`;
  return charged.isGreaterThan(amount)
    ? `LIQUIDA ${chargeText(type, month)}`
    : chargeText(type, month);
}

/** "AL CORRIENTE", "ADEUDA $700.00", "ADELANTO $1,400.00" (or both). */
export function balanceText({ outstanding, credit }: Balance): string {
  const parts = [
    outstanding.isPositive() && `ADEUDA ${money(outstanding)}`,
    credit.isPositive() && `ADELANTO ${money(credit)}`,
  ].filter(Boolean);
  return parts.length === 0 ? 'AL CORRIENTE' : parts.join(' Y ');
}

/** Who recorded a payment, as the audit log says: "DEPTO 502", "SUPERADMIN". */
export function recorderText(actor: AuditActor | null): string | null {
  if (!actor) return null;
  switch (actor.role) {
    case 'SUPERADMIN':
      return 'SUPERADMIN';
    case 'SYSTEM':
      return 'LA APP';
    case 'OWNER':
      return `DEPTO ${actor.unit.value}`;
    case 'READER':
      return actor.unit ? `SOLO LECTURA (DEPTO ${actor.unit.value})` : 'SOLO LECTURA';
  }
}

export const STATUS_TEXT: Record<ChargeStatus, string> = {
  PAID: 'PAGADO',
  PARTIAL: 'ABONADO',
  UNPAID: 'PENDIENTE',
};

const METHOD_TEXT: Record<PaymentMethod, string> = {
  CASH: 'Pago en efectivo.',
  TRANSFER: 'Pago por transferencia.',
  DEPOSIT: 'Pago por depósito.',
};

/** «junio de 2026», «octubre y noviembre de 2026», «diciembre de 2026 y enero de 2027». */
const monthsOf = (covered: readonly PaymentCoverage[]): string =>
  monthsText(covered.map((c) => c.month));

/**
 * What a receipt says it was paid for, written out as on the paper: «Cuota de mantenimiento
 * de octubre y noviembre de 2026; adelanto de $700.00. Pago por transferencia.» A charge it
 * paid part of is an «abono»; what was left of a charge, its «resto».
 */
export function conceptText(receipt: {
  readonly covered: readonly (PaymentCoverage & { readonly charged: Money })[];
  readonly ahead: Money;
  readonly paymentMethod: PaymentMethod | null;
}): string {
  const parts: string[] = [];
  for (const [type, name] of [
    ['MAINTENANCE_FEE', 'la cuota de mantenimiento'],
    ['SHIFT_SKIP_PENALTY', 'la multa por no tomar el turno'],
  ] as const) {
    const ofType = receipt.covered.filter((c) => c.type === type);
    const whole = ofType.filter((c) => c.settles && !c.charged.isGreaterThan(c.amount));
    const rest = ofType.filter((c) => c.settles && c.charged.isGreaterThan(c.amount));
    const part = ofType.filter((c) => !c.settles);
    // «la cuota de …» reads «cuota de …» on its own.
    if (whole.length > 0) parts.push(`${name.replace(/^la /, '')} de ${monthsOf(whole)}`);
    if (rest.length > 0) parts.push(`resto de ${name} de ${monthsOf(rest)}`);
    if (part.length > 0) parts.push(`abono a ${name} de ${monthsOf(part)}`);
  }
  if (receipt.ahead.isPositive()) parts.push(`adelanto de ${money(receipt.ahead)}`);
  const concept = `${capitalized(parts.join('; '))}.`;
  return receipt.paymentMethod ? `${concept} ${METHOD_TEXT[receipt.paymentMethod]}` : concept;
}

/** «Jorge Pérez» as captured in _Deptos_, or «Depto 502» without one. */
export const payerText = (receipt: {
  readonly ownerName: string | null;
  readonly unit: { readonly value: number };
}): string => receipt.ownerName?.trim() || `Depto ${receipt.unit.value}`;
