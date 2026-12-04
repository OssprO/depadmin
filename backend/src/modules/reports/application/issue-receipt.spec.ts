import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import { expense, payment, pesos } from '../../cashbook/domain/testing.js';
import { admin, owner } from '../../shifts/application/testing.js';
import { fingerprintOf, receiptStatement } from './receipt-fingerprint.js';
import { booksFixture } from './testing.js';

const m = (text: string) => YearMonth.parse(text);

/** 3 October: 502 holds October and records a payment of 401's. */
async function october() {
  const fx = booksFixture('2026-10-03');
  await fx.setStart.execute(admin, { month: m('2026-09'), openingBalance: pesos(5000) });
  await fx.open.execute(admin, m('2026-10'));
  const { id } = await fx.add.execute(owner(502), {
    ...payment('2026-10-03', 401, 700),
    paymentMethod: 'TRANSFER',
  });
  return { fx, id };
}

const stateOf = async (fx: Awaited<ReturnType<typeof october>>['fx'], id: string) =>
  (await fx.view.execute(owner(502), m('2026-10'))).rows.find((r) => r.movement.id === id)!
    .receiptIssue;

describe('a receipt’s fingerprint', () => {
  it('covers what the payment records, so changing any of it changes the fingerprint', async () => {
    const { fx, id } = await october();
    const original = (await fx.movements.findById(id))!;

    expect(receiptStatement(original)).toBe(
      '["depadmin-receipt-v1",1,401,"2026-10-03",70000,"TRANSFER",null]',
    );
    expect(fingerprintOf(original)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    for (const changes of [
      { amount: pesos(710) },
      { paymentMethod: 'CASH' as const },
      { description: 'Pagó en efectivo' },
    ]) {
      const revised = await fx.revise.execute(owner(502), id, changes);
      expect(fingerprintOf(revised)).not.toBe(fingerprintOf(original));
    }
  });
});

describe('issuing a receipt', () => {
  it('is the month’s administrator confirming it, audited with the fingerprint', async () => {
    const { fx, id } = await october();
    expect(await stateOf(fx, id)).toBe('NOT_ISSUED');

    const issue = await fx.issueReceipt.execute(owner(502), id);

    expect(issue).toMatchObject({
      movementId: id,
      folio: 1,
      issuedBy: { unit: UnitNumber.of(502) },
    });
    expect(await stateOf(fx, id)).toBe('ISSUED');
    expect(fx.audit.actions).toContain('RECEIPT_ISSUED');
    const entry = fx.audit.entries.at(-1)!;
    expect(entry.actor).toEqual(owner(502));
    expect(entry.change).toMatchObject({
      entity: 'receipt_issue',
      entityId: id,
      entityLabel: 'Folio 0001',
    });
    expect(entry.change.changes).toContainEqual({
      field: 'fingerprint',
      before: null,
      after: issue.fingerprint,
    });
    // The receipt now carries the issue, for its QR code.
    const receipt = await fx.accountDocuments.receiptOf(id);
    expect(receipt.issueState).toBe('ISSUED');
    expect(receipt.issue).toEqual({
      fingerprint: issue.fingerprint,
      unit: UnitNumber.of(502),
      issuedAt: fx.clock.now(),
    });
  });

  it('is not issued twice as it reads, but again once the payment is corrected', async () => {
    const { fx, id } = await october();
    await fx.issueReceipt.execute(owner(502), id);

    await expect(fx.issueReceipt.execute(owner(502), id)).rejects.toThrow(
      withCode('RECEIPT_ALREADY_ISSUED'),
    );

    await fx.revise.execute(owner(502), id, { amount: pesos(750) });
    expect(await stateOf(fx, id)).toBe('CHANGED');
    expect((await fx.accountDocuments.receiptOf(id)).issue).toBeNull();
    await fx.issueReceipt.execute(owner(502), id);
    expect(await stateOf(fx, id)).toBe('ISSUED');
    expect(fx.receiptIssues.issues).toHaveLength(2);
  });

  it('belongs to the shift administrator only: not the superadmin, a reader or another depto', async () => {
    const { fx, id } = await october();
    const tenant: Actor = { role: 'READER', userId: 'r', unit: UnitNumber.of(502) };

    await expect(fx.issueReceipt.execute(admin, id)).rejects.toThrow(withCode('SHIFT_ADMIN_ONLY'));
    await expect(fx.issueReceipt.execute(tenant, id)).rejects.toThrow(withCode('READ_ONLY'));
    await expect(fx.issueReceipt.execute(owner(401), id)).rejects.toThrow(
      withCode('NOT_RESPONSIBLE'),
    );
    expect((await fx.view.execute(admin, m('2026-10'))).canIssueReceipts).toBe(false);
    expect((await fx.view.execute(owner(502), m('2026-10'))).canIssueReceipts).toBe(true);
    expect(fx.receiptIssues.issues).toHaveLength(0);
  });

  it('closes with the administrator’s window, even for a closed month', async () => {
    const { fx, id } = await october();
    fx.clock.advanceDays(30); // 2 November: 502 still holds November.
    await fx.open.execute(admin, m('2026-11'));
    await fx.close.execute(admin, m('2026-09'));
    await fx.close.execute(owner(502), m('2026-10'));
    await fx.issueReceipt.execute(owner(502), id);

    fx.clock.advanceDays(35); // 7 December: 502's window ended on the 5th.
    const later = await fx.add.execute(admin, payment('2026-11-20', 402, 700));
    await expect(fx.issueReceipt.execute(owner(502), later.id)).rejects.toThrow(
      withCode('OUTSIDE_WRITE_WINDOW'),
    );
  });

  it('exists only for a live depto payment', async () => {
    const { fx, id } = await october();
    const cleaning = await fx.add.execute(owner(502), expense('2026-10-03', 'CLEANING', 270));
    await fx.remove.execute(owner(502), id);

    for (const target of [id, cleaning.id, '00000000-0000-4000-8000-000000000000']) {
      await expect(fx.issueReceipt.execute(owner(502), target)).rejects.toThrow(
        withCode('RECEIPT_NOT_FOUND'),
      );
    }
  });
});

describe('verifying a receipt', () => {
  it('confirms an issued receipt with its date and amount, nothing about who', async () => {
    const { fx, id } = await october();
    const { fingerprint } = await fx.issueReceipt.execute(owner(502), id);

    const result = await fx.verifyReceipt.execute(1, fingerprint);

    expect(result).toEqual({
      status: 'VALID',
      folio: 1,
      date: (await fx.movements.findById(id))!.date,
      amount: pesos(700),
      issuedAt: fx.clock.now(),
    });
  });

  it('answers an altered fingerprint as it answers a folio that does not exist', async () => {
    const { fx, id } = await october();
    const { fingerprint } = await fx.issueReceipt.execute(owner(502), id);
    const altered = (fingerprint[0] === 'A' ? 'B' : 'A') + fingerprint.slice(1);

    const answers = [
      await fx.verifyReceipt.execute(1, altered),
      await fx.verifyReceipt.execute(9999, fingerprint),
    ];

    expect(answers).toEqual([{ status: 'NOT_VALID' }, { status: 'NOT_VALID' }]);
  });

  it('does not vouch for a receipt that was never issued', async () => {
    const { fx, id } = await october();

    const fingerprint = fingerprintOf((await fx.movements.findById(id))!);

    expect(await fx.verifyReceipt.execute(1, fingerprint)).toEqual({ status: 'NOT_VALID' });
  });

  it('says when the payment was corrected after the issue, or removed', async () => {
    const { fx, id } = await october();
    const { fingerprint } = await fx.issueReceipt.execute(owner(502), id);

    await fx.revise.execute(owner(502), id, { amount: pesos(750) });
    expect(await fx.verifyReceipt.execute(1, fingerprint)).toEqual({ status: 'CHANGED', folio: 1 });

    // Corrected back, it says again what was issued.
    await fx.revise.execute(owner(502), id, { amount: pesos(700) });
    expect((await fx.verifyReceipt.execute(1, fingerprint)).status).toBe('VALID');

    await fx.remove.execute(owner(502), id);
    expect(await fx.verifyReceipt.execute(1, fingerprint)).toEqual({
      status: 'CANCELLED',
      folio: 1,
    });
  });
});

describe('the receipt’s PDF', () => {
  it('goes out signed by the app, issued or not', async () => {
    const { fx, id } = await october();

    const { pdf } = await fx.accountDocuments.receipt(id);

    expect(fx.signer.reasons).toEqual(['Recibo de pago folio 0001']);
    expect(new TextDecoder().decode(pdf)).toBe('receipt 1 signed');
    expect(fx.renderer.receipts.at(-1)!.issueState).toBe('NOT_ISSUED');
  });
});
