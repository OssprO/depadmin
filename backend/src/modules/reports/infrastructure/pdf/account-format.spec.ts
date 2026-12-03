import { describe, expect, it } from 'vitest';
import { LocalDate, Money, UnitNumber, YearMonth } from '../../../../shared-kernel/index.js';
import {
  balanceText,
  conceptText,
  coverageText,
  folioText,
  longDate,
  payerText,
  recorderText,
} from './account-format.js';

const pesos = (amount: number) => Money.ofPesos(amount);

describe('receipt and statement text', () => {
  it('writes the folio, the date and each charge a payment covered', () => {
    expect(folioText(42)).toBe('FOLIO 0042');
    expect(folioText(12345)).toBe('FOLIO 12345');
    expect(longDate(LocalDate.parse('2026-10-03'))).toBe('3 DE OCTUBRE DE 2026');
    const october = YearMonth.parse('2026-10');
    expect(
      coverageText({ month: october, type: 'MAINTENANCE_FEE', amount: pesos(700), settles: true }),
    ).toBe('CUOTA OCTUBRE 2026');
    expect(
      coverageText({ month: october, type: 'MAINTENANCE_FEE', amount: pesos(300), settles: false }),
    ).toBe('ABONO A CUOTA OCTUBRE 2026');
    // What an earlier payment left of the fee.
    expect(
      coverageText(
        { month: october, type: 'MAINTENANCE_FEE', amount: pesos(400), settles: true },
        pesos(700),
      ),
    ).toBe('LIQUIDA CUOTA OCTUBRE 2026');
    expect(
      coverageText({
        month: october,
        type: 'SHIFT_SKIP_PENALTY',
        amount: pesos(500),
        settles: true,
      }),
    ).toBe('MULTA POR NO TOMAR EL TURNO OCTUBRE 2026');
  });

  it('says how the account stands, and who recorded the payment', () => {
    expect(balanceText({ outstanding: Money.ZERO, credit: Money.ZERO })).toBe('AL CORRIENTE');
    expect(balanceText({ outstanding: pesos(400), credit: Money.ZERO })).toBe('ADEUDA $400.00');
    expect(balanceText({ outstanding: Money.ZERO, credit: pesos(1400) })).toBe(
      'ADELANTO $1,400.00',
    );
    expect(recorderText({ role: 'OWNER', unit: UnitNumber.of(502) })).toBe('DEPTO 502');
    expect(recorderText({ role: 'SUPERADMIN' })).toBe('SUPERADMIN');
    expect(recorderText(null)).toBeNull();
  });
});

describe('a receipt’s concept', () => {
  const month = (text: string) => YearMonth.parse(text);
  const fee = (
    text: string,
    paid: number,
    settles = true,
    charged = paid,
    type: 'MAINTENANCE_FEE' | 'SHIFT_SKIP_PENALTY' = 'MAINTENANCE_FEE',
  ) => ({
    month: month(text),
    type,
    amount: pesos(paid),
    settles,
    charged: pesos(charged),
  });
  const concept = (
    covered: ReturnType<typeof fee>[],
    ahead = 0,
    paymentMethod: 'CASH' | 'TRANSFER' | 'DEPOSIT' | null = null,
  ) => conceptText({ covered, ahead: pesos(ahead), paymentMethod });

  it('names the months it paid, and how', () => {
    expect(concept([fee('2026-06', 700)])).toBe('Cuota de mantenimiento de junio de 2026.');
    expect(concept([fee('2026-10', 700), fee('2026-11', 700)], 700, 'TRANSFER')).toBe(
      'Cuota de mantenimiento de octubre y noviembre de 2026; adelanto de $700.00. Pago por transferencia.',
    );
    expect(concept([fee('2026-12', 700), fee('2027-01', 700)], 0, 'CASH')).toBe(
      'Cuota de mantenimiento de diciembre de 2026 y enero de 2027. Pago en efectivo.',
    );
  });

  it('tells a part payment and what was left of a charge', () => {
    expect(concept([fee('2026-10', 300, false)], 0, 'DEPOSIT')).toBe(
      'Abono a la cuota de mantenimiento de octubre de 2026. Pago por depósito.',
    );
    expect(concept([fee('2026-10', 400, true, 700), fee('2026-11', 700)])).toBe(
      'Cuota de mantenimiento de noviembre de 2026; resto de la cuota de mantenimiento de octubre de 2026.',
    );
    expect(concept([fee('2026-09', 500, true, 500, 'SHIFT_SKIP_PENALTY')])).toBe(
      'Multa por no tomar el turno de septiembre de 2026.',
    );
  });

  it('is only an adelanto when nothing was owed', () => {
    expect(concept([], 1400)).toBe('Adelanto de $1,400.00.');
  });
});

describe('who a receipt is from', () => {
  it('is the owner, or the depto without one', () => {
    const unit = UnitNumber.of(502);
    expect(payerText({ ownerName: 'Jorge Pérez Álvarez', unit })).toBe('Jorge Pérez Álvarez');
    expect(payerText({ ownerName: null, unit })).toBe('Depto 502');
    expect(payerText({ ownerName: '  ', unit })).toBe('Depto 502');
  });
});
