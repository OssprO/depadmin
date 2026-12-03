import { describe, expect, it } from 'vitest';
import { UnitNumber, YearMonth } from '../../../../shared-kernel/index.js';
import { expense, payment, pesos } from '../../../cashbook/domain/testing.js';
import { admin } from '../../../shifts/application/testing.js';
import { booksFixture } from '../../application/testing.js';
import { rendererConfig } from '../../../../../test/support/config.js';
import { ReactPdfReportRenderer } from './react-pdf-report-renderer.js';

const m = (text: string) => YearMonth.parse(text);
const pages = (pdf: Uint8Array) =>
  (new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g) ?? []).length;

/** September with a payment and `expenses` small expenses, closed on 3 October. */
async function september(expenses: number) {
  const fx = booksFixture('2026-10-03');
  await fx.setStart.execute(admin, { month: m('2026-09'), openingBalance: pesos(50_000) });
  await fx.open.execute(admin, m('2026-09'));
  await fx.add.execute(admin, payment('2026-09-05', 401, 700));
  for (let i = 0; i < expenses; i++) {
    await fx.add.execute(admin, expense('2026-09-20', 'OTHER_EXPENSE', 10, `Insumo ${i + 1}`));
  }
  await fx.close.execute(admin, m('2026-09'));
  return fx.pdf.document(m('2026-09'));
}

describe('ReactPdfReportRenderer', () => {
  const renderer = new ReactPdfReportRenderer(rendererConfig);

  it('renders the month as a one-page PDF', async () => {
    const pdf = await renderer.render([await september(1)]);

    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    expect(pages(pdf)).toBe(1);
  }, 20_000);

  it('renders a month of the history sheet by sheet, as its paper', async () => {
    const fx = booksFixture('2026-10-03');
    await fx.startWithHistory.execute(admin, {
      month: m('2026-06'),
      openingBalance: pesos(1000),
      cutover: m('2026-08'),
    });
    await fx.add.execute(admin, payment('2026-07-02', 401, 1400));
    await fx.add.execute(admin, expense('2026-07-20', 'OTHER_EXPENSE', 50, 'Focos'));
    fx.paper.set('2026-07', [
      { fromDay: 1, responsible: null, movementIds: [], lines: [] },
      { fromDay: 10, responsible: 'Responsable: depto 402', movementIds: [], lines: [] },
    ]);
    const pdf = await renderer.render(await fx.pdf.documents(m('2026-07')));

    expect(pages(pdf)).toBe(2);
  }, 20_000);

  it('renders a payment’s receipt and an account statement, one page each', async () => {
    const fx = booksFixture('2026-10-03');
    await fx.setStart.execute(admin, { month: m('2026-09'), openingBalance: pesos(1000) });
    await fx.open.execute(admin, m('2026-10'));
    const { id } = await fx.add.execute(admin, {
      ...payment('2026-10-03', 401, 2100),
      description: 'Pagó por transferencia',
    });

    const receipt = await renderer.renderReceipt(await fx.accountDocuments.receiptOf(id));
    const statement = await renderer.renderStatement(
      await fx.accountDocuments.statementOf(UnitNumber.of(401)),
    );

    for (const pdf of [receipt, statement]) {
      expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
      expect(pages(pdf)).toBe(1);
    }
  }, 20_000);

  it('keeps a receipt on one page, however much it paid and however long its notes', async () => {
    const fx = booksFixture('2026-10-03');
    await fx.setStart.execute(admin, { month: m('2026-09'), openingBalance: pesos(1000) });
    await fx.open.execute(admin, m('2026-10'));
    const { id } = await fx.add.execute(admin, {
      ...payment('2026-10-03', 401, 700 * 30 + 0.5),
      description: 'Pagó atrasos, adelantos y todo lo que debía. '.repeat(11).slice(0, 500),
      paymentMethod: 'DEPOSIT',
    });
    const document = await fx.accountDocuments.receiptOf(id);
    const pdf = await renderer.renderReceipt({
      ...document,
      ownerName: 'María de los Ángeles Hernández Domínguez de la Concepción',
    });

    expect(pages(pdf)).toBe(1);
    if (process.env['RECEIPT_SAMPLE']) {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(process.env['RECEIPT_SAMPLE'], pdf);
    }
  }, 20_000);

  it('continues on more pages when the month has many rows', async () => {
    const pdf = await renderer.render([await september(60)]);

    expect(pages(pdf)).toBeGreaterThan(1);
  }, 20_000);

  it('renders the summary of a period, its tables and bars', async () => {
    const fx = booksFixture('2026-10-03');
    await fx.setStart.execute(admin, { month: m('2026-08'), openingBalance: pesos(5000) });
    await fx.open.execute(admin, m('2026-10'));
    await fx.add.execute(admin, payment('2026-09-05', 401, 1400));
    await fx.add.execute(admin, expense('2026-09-20', 'OTHER_EXPENSE', 2500, 'Bomba de agua'));

    const pdf = await renderer.renderSummary(await fx.summary.execute(m('2026-08'), m('2026-10')));

    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    expect(pages(pdf)).toBeGreaterThanOrEqual(1);
  }, 20_000);
});
