import { describe, expect, it } from 'vitest';
import { YearMonth, YearMonthRange } from '../../../../shared-kernel/index.js';
import { admin, owner, shiftsFixture, u } from '../../../shifts/application/testing.js';
import { rendererConfig } from '../../../../../test/support/config.js';
import { ReactPdfReportRenderer } from './react-pdf-report-renderer.js';
import { monthRange, periodNotes } from './shift-schedule-pdf.js';

const m = (text: string) => YearMonth.parse(text);
const pages = (pdf: Uint8Array) =>
  (new TextDecoder('latin1').decode(pdf).match(/\/Type\s*\/Page\b/g) ?? []).length;

/** 502 skipped October and November 2026 (501 covered), and 402 is inactive in 2027's Feb–Mar. */
async function schedule(from: string, to: string) {
  const fx = shiftsFixture('2026-09-15', {
    402: YearMonthRange.between(m('2027-02'), m('2027-03')),
  });
  await fx.delegate.execute(owner(501), {
    from: m('2026-10'),
    to: m('2026-11'),
    delegateUnit: u(501),
    reason: 'SKIPPED_SHIFT',
  });
  return fx.schedule.execute(m(from), m(to));
}

describe('The shift schedule PDF', () => {
  it('writes each period’s delegation, penalty, inactive depto and missing cover', async () => {
    const { periods } = await schedule('2026-07', '2027-03');

    expect(periods.map(periodNotes)).toEqual([
      ['Antes de la rotación: sin turno'],
      [],
      ['No tomó el turno: lo cubre 501', 'Multa a 502: 2 x $500.00'],
      [],
      ['Depto 402 inactivo', 'Sin responsable'],
    ]);
  });

  it('names part of a period when a note covers only some of its months', async () => {
    const fx = shiftsFixture('2026-10-02');
    // An owner hands over whole periods only; the superadmin may cover part of one.
    await fx.delegate.execute(admin, {
      from: m('2027-01'),
      to: m('2027-01'),
      delegateUnit: u(301),
      reason: 'OTHER',
    });
    const { periods } = await fx.schedule.execute(m('2026-12'), m('2027-01'));

    expect(periods.map(periodNotes)).toEqual([['Otro acuerdo: lo cubre 301 (ene 2027)']]);
  });

  it('writes month ranges as the building does', () => {
    expect(monthRange(m('2026-10'), m('2026-10'))).toBe('oct 2026');
    expect(monthRange(m('2026-10'), m('2026-11'))).toBe('oct-nov 2026');
    expect(monthRange(m('2026-12'), m('2027-01'))).toBe('dic 2026 - ene 2027');
  });

  it('fits a whole cycle of shifts on one page', async () => {
    const pdf = await new ReactPdfReportRenderer(rendererConfig).renderShiftSchedule(
      await schedule('2026-08', '2028-03'),
    );

    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    expect(pages(pdf)).toBe(1);
  });
});
