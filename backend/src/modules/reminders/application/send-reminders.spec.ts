import { describe, expect, it } from 'vitest';
import { RecordingOutbox } from '../../../../test/support/outbox.js';
import { Instant, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import { pesos } from '../../cashbook/domain/testing.js';
import { EmailRecipients } from '../../identity/application/index.js';
import {
  fakeHasher,
  givenOwner,
  givenSuperadmin,
  InMemoryUserRepository,
} from '../../identity/application/testing.js';
import { User } from '../../identity/domain/index.js';
import { HmacUnsubscribeLinks } from '../../identity/infrastructure/hmac-unsubscribe-links.js';
import { booksFixture } from '../../reports/application/testing.js';
import { admin } from '../../shifts/application/testing.js';
import { LoadShiftCalendar } from '../../shifts/application/index.js';
import { ListUnits } from '../../units/application/index.js';
import { describeRun, SendReminders } from './send-reminders.js';
import { InMemoryReminderLog } from './testing.js';

const m = (text: string) => YearMonth.parse(text);

/**
 * The building on `today`: the books live from August 2026, every month opened (which
 * charged its fees) and nobody has paid; August to October closed. 502 holds October and
 * November, 401 December and January.
 */
async function building(today: string, open: string[] = []) {
  const fx = booksFixture(today);
  await fx.setStart.execute(admin, { month: m('2026-08'), openingBalance: pesos(5000) });
  await fx.openCurrent.execute();
  for (const month of ['2026-08', '2026-09', '2026-10', '2026-11']) {
    if (month < today.slice(0, 7) && !open.includes(month)) await fx.close.execute(admin, m(month));
  }
  const users = new InMemoryUserRepository();
  const outbox = new RecordingOutbox(fx.unitOfWork);
  const log = new InMemoryReminderLog();
  const links = new HmacUnsubscribeLinks('a-secret-of-at-least-thirty-two-characters');
  const send = new SendReminders(
    fx.ledger,
    new LoadShiftCalendar(
      fx.delegations,
      new ListUnits(fx.unitRepository),
      fx.temporaryDelegations,
    ),
    fx.accounts,
    new EmailRecipients(users, links, fx.clock),
    outbox,
    log,
    fx.unitOfWork,
    fx.clock,
  );

  const withEmail = async (user: User, address: string) => {
    user.confirmEmail(user.requestEmail(address));
    await users.save(user);
    return user;
  };
  const owner = async (unit: number, address: string) =>
    withEmail(await givenOwner(users, UnitNumber.of(unit), 'p'), address);
  const tenantOf = async (unit: number, address: string) =>
    withEmail(
      User.createReader(
        `u-tenant-${unit}`,
        `inquilino${unit}`,
        { unit: UnitNumber.of(unit), expiresOn: null },
        await fakeHasher.hash('p'),
      ),
      address,
    );
  const superadmin = async (address: string) => withEmail(await givenSuperadmin(users), address);
  const sent = (kind: string) => outbox.emails.filter((email) => email.kind === kind);
  return { fx, users, outbox, log, send, owner, tenantOf, superadmin, sent };
}

describe('SendReminders (ADR-0035)', () => {
  it('sends each reminder due once, to the depto it is for', async () => {
    const b = await building('2026-11-25');
    await b.owner(401, 'cuatro@ejemplo.mx');
    await b.owner(502, 'cinco@ejemplo.mx');

    expect(await b.send.execute()).toEqual({ skipped: null, sent: 2, emails: 2 });
    expect(b.outbox.emails.map(({ kind, to }) => `${kind} ${to}`)).toEqual([
      'REMINDER_SHIFT_STARTS cuatro@ejemplo.mx',
      'REMINDER_HANDOVER cinco@ejemplo.mx',
    ]);
    expect(b.sent('REMINDER_HANDOVER')[0]).toMatchObject({
      subject: 'Tu turno termina el 30 de noviembre',
      paragraphs: [
        'El turno del depto 502 termina el 30 de noviembre de 2026. Tu entrega es hasta el 5 de diciembre de 2026:',
        'Cierra noviembre de 2026, con todos sus movimientos.',
        'Sigue el depto 401, con diciembre de 2026 y enero de 2027. Si no va a tomar el turno, regístralo en «Turnos»: lo cubres tú o el depto que elijas.',
        'Después del 5 de diciembre de 2026, solo el superadmin puede cerrar tus meses o registrar la entrega.',
        'Te llega por la cuenta «502». Puedes dejar de recibir los recordatorios del turno por correo en «Mi cuenta», o con el enlace del final.',
      ],
      action: { label: 'Ir a Turnos', path: '/shifts' },
      urgent: false,
      // Of use through 5 December: by the 6th, or not at all.
      sendBy: Instant.ofEpochMillis(Date.parse('2026-12-06T18:00:00Z')),
    });
    expect(b.sent('REMINDER_HANDOVER')[0]?.unsubscribe?.page).toMatch(
      /^\/email\/unsubscribe#[\w-]+\.SHIFT_REMINDERS\./,
    );
    const [starts] = b.sent('REMINDER_SHIFT_STARTS');
    expect(starts?.subject).toBe('Tu turno de administrador empieza el 1 de diciembre');
    expect(starts?.paragraphs).toContain(
      'Del 1 de diciembre de 2026 al 31 de enero de 2027, el depto 401 administra el edificio en DepAdmin.',
    );

    // The next run, or the next day, finds them sent.
    b.fx.clock.advanceDays(1);
    expect(await b.send.execute()).toEqual({ skipped: null, sent: 0, emails: 0 });
    expect(b.outbox.emails).toHaveLength(2);
  });

  it('tells each depto what it owes on the 1st, also its tenant, if they want it', async () => {
    const b = await building('2026-12-01');
    await b.owner(401, 'cuatro@ejemplo.mx');
    await b.tenantOf(401, 'inquilina@ejemplo.mx');
    const o302 = await b.owner(302, 'tres@ejemplo.mx');
    o302.receive('PAYMENT_REMINDERS', false);
    await b.users.save(o302);
    await b.superadmin('admin@ejemplo.mx');

    await b.send.execute();

    const payments = b.sent('REMINDER_PAYMENT');
    expect(payments.map(({ to }) => to)).toEqual(['cuatro@ejemplo.mx', 'inquilina@ejemplo.mx']);
    expect(payments[1]).toMatchObject({
      subject: 'Depto 401: $3,500 por pagar',
      paragraphs: [
        'Este es el recordatorio de cada mes de DepAdmin, la app de tu edificio. El depto 401 tiene por pagar:',
        'De diciembre de 2026: $700 de cuota.',
        'De antes: $2,800, de agosto, septiembre, octubre y noviembre de 2026.',
        'En total: $3,500.',
        'Si ya pagaste, quizá falta que el administrador en turno lo registre. En la app ves los pagos que ya están.',
        'Te llega por la cuenta «inquilino401». Puedes dejar de recibir los recordatorios de pago por correo en «Mi cuenta», o con el enlace del final.',
      ],
      action: { label: 'Ver el estado de cuenta', path: '/accounts/401' },
    });
    // The shift's reminders reach the owner only.
    expect(b.sent('REMINDER_SHIFT_STARTS').map(({ to }) => to)).toEqual(['cuatro@ejemplo.mx']);
  });

  it('keeps a reminder nobody can get yet for when someone can', async () => {
    const b = await building('2026-11-25');
    await b.send.execute();
    expect(b.outbox.emails).toEqual([]);
    expect(b.log.sent.size).toBe(0);

    b.fx.clock.advanceDays(2);
    await b.owner(401, 'cuatro@ejemplo.mx');
    expect(await b.send.execute()).toMatchObject({ sent: 1 });
    expect(b.sent('REMINDER_SHIFT_STARTS').map(({ to }) => to)).toEqual(['cuatro@ejemplo.mx']);
  });

  it('works nothing out while emails are not set up, so none waits to expire', async () => {
    const b = await building('2026-11-25');
    await b.owner(401, 'cuatro@ejemplo.mx');
    b.outbox.delivers = false;

    const run = await b.send.execute();
    expect(run).toEqual({ skipped: 'NO_EMAIL_PROVIDER', sent: 0, emails: 0 });
    expect(describeRun(run)).toBe('No reminders: emails are not set up');
    expect(b.log.sent.size).toBe(0);

    b.outbox.delivers = true;
    expect(describeRun(await b.send.execute())).toBe('Sent 1 reminders in 1 emails');
  });

  it('tells the superadmin about a month nobody else can close any more', async () => {
    const b = await building('2026-12-06', ['2026-11']);
    await b.superadmin('admin@ejemplo.mx');
    await b.owner(502, 'cinco@ejemplo.mx');

    await b.send.execute();

    // 502 hears only of its payment: its window to close November is over.
    expect(b.outbox.emails.map(({ kind, to }) => `${kind} ${to}`)).toEqual([
      'REMINDER_PAYMENT cinco@ejemplo.mx',
      'REMINDER_MONTH_LEFT_OPEN admin@ejemplo.mx',
    ]);
    expect(b.sent('REMINDER_MONTH_LEFT_OPEN')[0]).toMatchObject({
      subject: 'Noviembre de 2026 quedó abierto',
      action: { label: 'Ir al libro', path: '/book/2026-11' },
    });
  });

  it('says nothing before the books start', async () => {
    const fx = booksFixture('2026-11-25');
    const send = new SendReminders(
      fx.ledger,
      new LoadShiftCalendar(
        fx.delegations,
        new ListUnits(fx.unitRepository),
        fx.temporaryDelegations,
      ),
      fx.accounts,
      new EmailRecipients(
        new InMemoryUserRepository(),
        new HmacUnsubscribeLinks('x'.repeat(32)),
        fx.clock,
      ),
      new RecordingOutbox(fx.unitOfWork),
      new InMemoryReminderLog(),
      fx.unitOfWork,
      fx.clock,
    );
    const run = await send.execute();
    expect(describeRun(run)).toBe('No reminders: the books have not started');
  });
});
