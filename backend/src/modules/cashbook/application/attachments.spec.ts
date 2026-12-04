import { describe, expect, it } from 'vitest';
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { FakeFileStore, fakeJpeg, fakePdf } from '../../../../test/support/file-store.js';
import { FakeMonthLedger } from '../../../../test/support/month-ledger.js';
import { type Actor, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import { LoadShiftCalendar } from '../../shifts/application/index.js';
import {
  admin,
  InMemoryShiftDelegationRepository,
  InMemoryTemporaryDelegationRepository,
  owner,
} from '../../shifts/application/testing.js';
import { ListUnits } from '../../units/application/index.js';
import { buildingWith } from '../../units/application/testing.js';
import { CashMovement } from '../domain/index.js';
import { expense } from '../domain/testing.js';
import { AttachToMovement, ReadAttachment, RemoveAttachment } from './attachments.js';
import { CashbookAccess } from './cashbook-access.js';
import { ReadCashbook } from './read-cashbook.js';
import { InMemoryAttachmentRepository, InMemoryCashMovementRepository } from './testing.js';

// 3 October 2026: 502 holds October; 501 is in its handover for September; August is
// closed. May to July are the building's history, transcribed from paper.
const tenant: Actor = { role: 'READER', userId: 'u-tenant', unit: UnitNumber.of(302) };
const m = (text: string) => YearMonth.parse(text);

function setup() {
  const movements = new InMemoryCashMovementRepository();
  const ledger = new FakeMonthLedger()
    .set('2026-06', 'OPEN')
    .set('2026-08', 'CLOSED')
    .set('2026-09', 'OPEN')
    .set('2026-10', 'OPEN');
  ledger.cutoverIn(m('2026-08'));
  const unitOfWork = new FakeUnitOfWork();
  const audit = new RecordingAuditTrail(unitOfWork);
  const clock = FixedClock.on('2026-10-03');
  const calendars = new LoadShiftCalendar(
    new InMemoryShiftDelegationRepository(),
    new ListUnits(buildingWith()),
    new InMemoryTemporaryDelegationRepository(),
  );
  const access = new CashbookAccess(movements, ledger, clock, calendars);
  const links = new InMemoryAttachmentRepository(movements);
  const files = new FakeFileStore(unitOfWork);
  const row = async (date: string, removed = false) => {
    const movement = CashMovement.restore(
      crypto.randomUUID(),
      expense(date, 'OTHER_EXPENSE', 85, 'Foco'),
      removed,
      null,
    );
    await movements.save([movement]);
    return movement.id;
  };
  return {
    audit,
    files,
    row,
    attach: new AttachToMovement(movements, links, files, unitOfWork, audit, clock, access),
    remove: new RemoveAttachment(movements, links, files, unitOfWork, audit, clock, access),
    read: new ReadAttachment(links, files),
    book: new ReadCashbook(movements, ledger, links, files),
  };
}

const ticket = { name: 'Ticket de la ferretería.jpeg', bytes: fakeJpeg() };

describe('a file on a row of the book (ADR-0036)', () => {
  it('is added by whoever can write the month, audited, and read by everyone', async () => {
    const fx = setup();
    const id = await fx.row('2026-10-02');

    const { file } = await fx.attach.execute(owner(502), id, ticket);

    expect(file).toMatchObject({ name: 'Ticket de la ferretería.jpg', mediaType: 'image/jpeg' });
    expect(fx.audit.entries).toEqual([
      {
        actor: owner(502),
        change: {
          action: 'ATTACHMENT_ADDED',
          entity: 'attachment',
          entityId: file.id,
          entityLabel: 'Ticket de la ferretería.jpg',
          changes: [
            { field: 'movement', before: null, after: id },
            { field: 'name', before: null, after: 'Ticket de la ferretería.jpg' },
            { field: 'mediaType', before: null, after: 'image/jpeg' },
            { field: 'size', before: null, after: 64 },
            { field: 'sha256', before: null, after: file.sha256 },
          ],
        },
      },
    ]);
    expect((await fx.book.attachmentsOf(m('2026-10'))).get(id)).toEqual([file]);
    expect((await fx.read.execute(id, file.id)).bytes).toEqual(fakeJpeg());
  });

  it('is refused to whoever cannot write the month, before anything reaches the disk', async () => {
    const fx = setup();
    const id = await fx.row('2026-10-02');

    await expect(fx.attach.execute(tenant, id, ticket)).rejects.toThrow(withCode('READ_ONLY'));
    await expect(fx.attach.execute(owner(401), id, ticket)).rejects.toThrow(
      withCode('NOT_RESPONSIBLE'),
    );
    expect(fx.files.kept.size).toBe(0);
  });

  it('is frozen with a closed month, and never added to a removed row', async () => {
    const fx = setup();
    const august = await fx.row('2026-08-20');
    const removed = await fx.row('2026-10-01', true);

    await expect(fx.attach.execute(admin, august, ticket)).rejects.toThrow(
      withCode('MONTH_CLOSED'),
    );
    await expect(fx.attach.execute(owner(502), removed, ticket)).rejects.toThrow(
      withCode('MOVEMENT_NOT_FOUND'),
    );
    await expect(fx.attach.execute(owner(502), crypto.randomUUID(), ticket)).rejects.toThrow(
      withCode('MOVEMENT_NOT_FOUND'),
    );
  });

  it('keeps five per row at most, and only photos and PDFs', async () => {
    const fx = setup();
    const id = await fx.row('2026-10-02');
    for (let i = 0; i < 5; i++) {
      await fx.attach.execute(owner(502), id, { name: `hoja-${i}.pdf`, bytes: fakePdf() });
    }

    await expect(fx.attach.execute(owner(502), id, ticket)).rejects.toThrow(
      withCode('ATTACHMENTS_FULL'),
    );
    const other = await fx.row('2026-10-02');
    const page = new TextEncoder().encode('<html>');
    await expect(
      fx.attach.execute(owner(502), other, { name: 'a.jpg', bytes: page }),
    ).rejects.toThrow(withCode('FILE_TYPE_UNSUPPORTED'));
  });

  it("is not audited in a month of the building's history", async () => {
    const fx = setup();
    const june = await fx.row('2026-06-15');

    await fx.attach.execute(admin, june, ticket);
    expect(fx.audit.entries).toEqual([]);
  });

  it('is taken off while the month is open, and then no longer read', async () => {
    const fx = setup();
    const id = await fx.row('2026-10-02');
    const other = await fx.row('2026-10-02');
    const { file } = await fx.attach.execute(owner(502), id, ticket);

    await expect(fx.remove.execute(owner(502), other, file.id)).rejects.toThrow(
      withCode('ATTACHMENT_NOT_FOUND'),
    );
    await expect(fx.read.execute(other, file.id)).rejects.toThrow(withCode('ATTACHMENT_NOT_FOUND'));
    await fx.remove.execute(owner(502), id, file.id);

    expect(fx.audit.actions).toEqual(['ATTACHMENT_ADDED', 'ATTACHMENT_REMOVED']);
    expect((await fx.book.attachmentsOf(m('2026-10'))).get(id)).toBeUndefined();
    await expect(fx.read.execute(id, file.id)).rejects.toThrow(withCode('ATTACHMENT_NOT_FOUND'));
    await expect(fx.remove.execute(owner(502), id, file.id)).rejects.toThrow(
      withCode('ATTACHMENT_NOT_FOUND'),
    );
  });
});
