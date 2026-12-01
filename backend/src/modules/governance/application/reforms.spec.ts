import { beforeEach, describe, expect, it } from 'vitest';
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { RecordingOutbox } from '../../../../test/support/outbox.js';
import { FakeShiftRoster } from '../../../../test/support/shift-roster.js';
import {
  type Actor,
  Instant,
  LocalDate,
  UnitNumber,
  YearMonthRange,
  YearMonth,
} from '../../../shared-kernel/index.js';
import { EmailRecipients } from '../../identity/application/index.js';
import {
  givenOwner,
  givenSuperadmin,
  InMemoryUserRepository,
} from '../../identity/application/testing.js';
import { HmacUnsubscribeLinks } from '../../identity/infrastructure/hmac-unsubscribe-links.js';
import {
  ApplyVotedChange,
  GetRates,
  GetVotingRules,
  WithdrawVotedChange,
} from '../../settings/application/index.js';
import {
  initialRateSettings,
  InMemoryRateSettingsRepository,
  InMemoryVotingRulesRepository,
} from '../../settings/application/testing.js';
import { ListUnits } from '../../units/application/index.js';
import { buildingWith } from '../../units/application/testing.js';
import { FakeMonthLedger } from '../../../../test/support/month-ledger.js';
import {
  ApplyReform,
  CastVote,
  CloseReforms,
  CurrentParameters,
  ListReforms,
  PendingVotes,
  ProposeReform,
  PublishReform,
  ReadReform,
  ProposeParameterChange,
  ReformAccess,
  ReformDecision,
  ReformsToApply,
  UnapplyReform,
  UpdateReform,
  VotingRulesFromSettings,
  WithdrawReform,
} from './reforms.js';
import { InMemoryDocumentRepository, InMemoryReformRepository } from './testing.js';

const owner = (unit: number): Actor => ({
  role: 'OWNER',
  userId: `u-${unit}`,
  unit: UnitNumber.of(unit),
});
const reader: Actor = { role: 'READER', userId: 'u-reader', unit: UnitNumber.of(302) };
const noise = {
  title: 'Ruido el fin de semana',
  reason: 'Se pidió terminar a la 1:00 los sábados.',
  text: '## Ruido\n- Sábado y domingo, hasta la 1:00.',
};
const pets = {
  title: 'Mascotas en la azotea',
  reason: 'Que no suban a la azotea.',
  text: '## Mascotas\n- No suben a la azotea.',
};

describe('reforms and votes (ADR-0038)', () => {
  let clock: FixedClock;
  let users: InMemoryUserRepository;
  let documents: InMemoryDocumentRepository;
  let reforms: InMemoryReformRepository;
  let unitOfWork: FakeUnitOfWork;
  let audit: RecordingAuditTrail;
  let outbox: RecordingOutbox;
  let inactive: Record<number, YearMonthRange>;
  let admin: Actor;
  let rates: InMemoryRateSettingsRepository;
  let rules: InMemoryVotingRulesRepository;
  let months: FakeMonthLedger;

  beforeEach(async () => {
    // December 2026 is 401's.
    clock = FixedClock.on('2026-12-02');
    users = new InMemoryUserRepository();
    documents = new InMemoryDocumentRepository();
    reforms = new InMemoryReformRepository();
    unitOfWork = new FakeUnitOfWork();
    audit = new RecordingAuditTrail(unitOfWork);
    outbox = new RecordingOutbox(unitOfWork);
    inactive = {};
    rates = initialRateSettings();
    rules = new InMemoryVotingRulesRepository();
    // November is closed and December open: a rate changes from January on.
    months = new FakeMonthLedger().set('2026-11', 'CLOSED').set('2026-12', 'OPEN');
    documents.versions.push({
      kind: 'HOUSE_RULES',
      number: 1,
      origin: 'INITIAL',
      text: '## Ruido\n- Sábado y domingo, hasta las 2:00.',
      effectiveFrom: LocalDate.parse('2023-01-14'),
      reason: 'Minuta de la reunión del 14 de enero de 2023',
      recordedAt: Instant.ofEpochMillis(0),
      recordedBy: 'u-admin',
      reformId: null,
    });
    const withEmail = async (user: Awaited<ReturnType<typeof givenOwner>>, address: string) => {
      user.confirmEmail(user.requestEmail(address));
      await users.save(user);
      return user.actor;
    };
    admin = await withEmail(await givenSuperadmin(users), 'admin@ejemplo.mx');
    await withEmail(await givenOwner(users, UnitNumber.of(401), 'p'), 'cuatro@ejemplo.mx');
    await withEmail(await givenOwner(users, UnitNumber.of(501), 'p'), 'cinco@ejemplo.mx');
  });

  const access = () =>
    new ReformAccess(
      reforms,
      new FakeShiftRoster({ '2026-12': [401] }),
      new ListUnits(buildingWith(inactive)),
      clock,
    );
  const recipients = () =>
    new EmailRecipients(
      users,
      new HmacUnsubscribeLinks('a-secret-of-at-least-thirty-two-characters'),
      clock,
    );
  const decision = () => new ReformDecision(reforms, documents, recipients(), outbox, audit);
  const propose = (
    actor: Actor,
    content = noise,
    kind: 'HOUSE_RULES' | 'AGREEMENTS' = 'HOUSE_RULES',
  ) => new ProposeReform(reforms, documents, access(), clock).execute(actor, kind, content);
  const publish = (actor: Actor, id: string) =>
    new PublishReform(
      reforms,
      documents,
      new VotingRulesFromSettings(new GetVotingRules(rules, clock)),
      access(),
      recipients(),
      outbox,
      unitOfWork,
      audit,
      clock,
    ).execute(actor, id);
  const vote = (unit: number | Actor, id: string, inFavor = true) =>
    new CastVote(reforms, documents, access(), decision(), unitOfWork, audit, clock).execute(
      typeof unit === 'number' ? owner(unit) : unit,
      id,
      inFavor,
    );
  const list = (actor: Actor) =>
    new ListReforms(reforms, documents, access()).execute(actor, 'HOUSE_RULES');
  const parameters = () =>
    new CurrentParameters(new GetRates(rates), new GetVotingRules(rules, clock));
  const read = (actor: Actor, id: string) =>
    new ReadReform(documents, access(), parameters(), clock).execute(actor, id);
  const applyVoted = () => new ApplyVotedChange(rates, rules, unitOfWork, audit, clock, months);
  const status = async (id: string) => (await reforms.findById(id))?.status;

  /** 401's reform, published. */
  async function opened(content = noise): Promise<string> {
    const { id } = await propose(owner(401), content);
    await publish(owner(401), id);
    return id;
  }

  it('is drafted by the shift administrator in private, then published to the owners by email', async () => {
    const { id } = await propose(owner(401));
    expect((await list(owner(501))).reforms).toEqual([]);
    expect((await list(owner(401))).reforms.map(({ reform }) => reform.status)).toEqual(['DRAFT']);
    expect((await list(owner(401))).canPropose).toBe(true);
    expect((await list(owner(501))).canPropose).toBe(false);
    await expect(read(owner(501), id)).rejects.toThrow(withCode('REFORM_NOT_FOUND'));
    // A draft is the proposer's own: nothing in the audit log, nobody told.
    expect(audit.entries).toEqual([]);

    await publish(owner(401), id);

    const seen = await read(reader, id);
    expect(seen.reform).toMatchObject({ status: 'VOTING', majority: 6 });
    expect(String(seen.reform.closesOn)).toBe('2026-12-17');
    expect(seen.baseText).toBe('## Ruido\n- Sábado y domingo, hasta las 2:00.');
    expect(seen.can).toEqual({
      edit: false,
      publish: false,
      withdraw: false,
      update: false,
      vote: false,
      apply: false,
      unapply: false,
    });
    expect((await read(owner(501), id)).can.vote).toBe(true);
    expect(audit.actions).toEqual(['REFORM_PUBLISHED']);
    // The owners, not the superadmin: they are the ones who vote.
    expect(outbox.emails.map((email) => [email.to, email.subject])).toEqual([
      ['cuatro@ejemplo.mx', 'Votación: Ruido el fin de semana'],
      ['cinco@ejemplo.mx', 'Votación: Ruido el fin de semana'],
    ]);
    expect(outbox.emails[0]?.action?.path).toBe(`/rules/house-rules/reforms/${id}`);
  });

  it('is proposed only by whoever holds the shift, from a version in force', async () => {
    await expect(propose(admin)).rejects.toThrow(withCode('SHIFT_ADMIN_ONLY'));
    await expect(propose(owner(501))).rejects.toThrow(withCode('SHIFT_ADMIN_ONLY'));
    await expect(propose(reader)).rejects.toThrow(withCode('READ_ONLY'));
    await expect(propose(owner(401), noise, 'AGREEMENTS')).rejects.toThrow(
      withCode('DOCUMENT_NOT_FOUND'),
    );
  });

  it('is approved by the sixth vote: the next version, the others outdated, everyone told', async () => {
    const noiseId = await opened();
    const petsId = await opened(pets);
    outbox.emails.length = 0;

    for (const unit of [101, 102, 201, 202, 301]) await vote(unit, noiseId);
    await vote(302, noiseId, false);
    expect(await status(noiseId)).toBe('VOTING');
    await vote(401, noiseId);

    expect(await status(noiseId)).toBe('APPROVED');
    const document = await documents.load('HOUSE_RULES');
    expect(document.current).toMatchObject({
      number: 2,
      origin: 'REFORM',
      reformId: noiseId,
      text: noise.text,
      effectiveFrom: LocalDate.parse('2026-12-02'),
    });
    expect((await read(owner(501), noiseId)).resultingVersion).toBe(2);
    expect(await status(petsId)).toBe('OUTDATED');
    expect(audit.actions.slice(-4)).toEqual([
      'REFORM_VOTE_CAST',
      'DOCUMENT_VERSION_ADDED',
      'REFORM_OUTDATED',
      'REFORM_APPROVED',
    ]);
    expect(audit.entries.find((e) => e.change.action === 'REFORM_OUTDATED')?.actor.role).toBe(
      'SYSTEM',
    );
    // Its result reaches everyone who wants it, the superadmin too.
    expect(outbox.emails.map((email) => email.subject)).toEqual([
      'Reforma aprobada: Ruido el fin de semana',
      'Reforma aprobada: Ruido el fin de semana',
      'Reforma aprobada: Ruido el fin de semana',
    ]);
    // The vote is over.
    await expect(vote(501, noiseId)).rejects.toThrow(withCode('REFORM_NOT_OPEN'));

    // The outdated one is moved onto version 2 by its proposer, its votes gone.
    await expect(vote(101, petsId)).rejects.toThrow(withCode('REFORM_NOT_OPEN'));
    await new UpdateReform(reforms, documents, access(), unitOfWork, audit).execute(
      owner(401),
      petsId,
    );
    const updated = await read(owner(401), petsId);
    expect(updated.reform).toMatchObject({ status: 'DRAFT', baseVersion: 2, votes: [] });
    expect(updated.baseText).toBe(noise.text);
    expect(updated.can).toMatchObject({ edit: true, publish: true });
    await publish(owner(401), petsId);
    expect(await status(petsId)).toBe('VOTING');
  });

  it('takes one vote per depto, from the owner of an active depto', async () => {
    inactive = { 102: YearMonthRange.startingAt(YearMonth.parse('2026-11')) };
    const id = await opened();
    await vote(401, id);

    await expect(vote(401, id, false)).rejects.toThrow(withCode('ALREADY_VOTED'));
    await expect(vote(reader, id)).rejects.toThrow(withCode('READ_ONLY'));
    await expect(vote(admin, id)).rejects.toThrow(withCode('OWNERS_VOTE'));
    await expect(vote(102, id)).rejects.toThrow(withCode('VOTE_UNIT_INACTIVE'));
    const seen = await read(owner(501), id);
    expect(seen.tally).toEqual({ inFavor: 1, against: 0, pending: 8, inactive: 1 });
    expect((await read(owner(102), id)).can.vote).toBe(false);
  });

  it('is rejected once out of reach, and at its deadline under the system', async () => {
    const early = await opened();
    for (const unit of [101, 102, 201, 202, 301]) await vote(unit, early, false);
    expect(await status(early)).toBe('REJECTED');

    const late = await opened(pets);
    for (const unit of [101, 102, 201]) await vote(unit, late);
    clock = FixedClock.on('2026-12-18');
    outbox.emails.length = 0;

    const closed = await new CloseReforms(
      reforms,
      documents,
      access(),
      decision(),
      unitOfWork,
      clock,
    ).execute();

    expect(closed).toBe(1);
    expect(await status(late)).toBe('REJECTED');
    const last = audit.entries.at(-1);
    expect([last?.change.action, last?.actor.role]).toEqual(['REFORM_REJECTED', 'SYSTEM']);
    expect(outbox.emails.map((email) => email.subject)).toContain(
      'Reforma rechazada: Mascotas en la azotea',
    );
    expect((await documents.load('HOUSE_RULES')).current?.number).toBe(1);
  });

  it('waits in each owner’s pending tasks until their depto votes', async () => {
    const pending = (actor: Actor) => new PendingVotes(reforms, access(), clock).execute(actor);
    const id = await opened();

    expect((await pending(owner(501))).map((reform) => reform.id)).toEqual([id]);
    await vote(501, id);
    expect(await pending(owner(501))).toEqual([]);
    expect(await pending(reader)).toEqual([]);
    expect(await pending(admin)).toEqual([]);
  });

  it('is withdrawn by its proposer, recorded only once it was published', async () => {
    const withdraw = (actor: Actor, id: string) =>
      new WithdrawReform(reforms, access(), unitOfWork, audit, clock).execute(actor, id);
    const { id: draft } = await propose(owner(401));
    await withdraw(owner(401), draft);
    expect(audit.entries).toEqual([]);

    const id = await opened(pets);
    await expect(withdraw(owner(501), id)).rejects.toThrow(withCode('REFORM_NOT_YOURS'));
    await withdraw(owner(401), id);
    expect(await status(id)).toBe('WITHDRAWN');
    expect(audit.actions).toEqual(['REFORM_PUBLISHED', 'REFORM_WITHDRAWN']);
  });

  describe('of a parameter (phase 27b)', () => {
    const feeFromJanuary = {
      parameter: 'maintenanceFee',
      value: 75_000,
      appliesFrom: YearMonth.parse('2027-01'),
    } as const;
    const proposeFee = (actor: Actor) =>
      new ProposeParameterChange(reforms, access(), clock).execute(
        actor,
        { title: 'Cuota a $750', reason: 'Subió la luz.' },
        feeFromJanuary,
      );
    const apply = (actor: Actor, id: string, from = '2027-01') =>
      new ApplyReform(reforms, documents, access(), applyVoted(), unitOfWork, audit, clock).execute(
        actor,
        id,
        YearMonth.parse(from),
      );
    const unapply = (actor: Actor, id: string) =>
      new UnapplyReform(
        reforms,
        documents,
        access(),
        new WithdrawVotedChange(rates, rules, unitOfWork, audit, clock, months),
        unitOfWork,
        audit,
      ).execute(actor, id);
    const fee = async (month: string) =>
      String((await new GetRates(rates).forMonth(YearMonth.parse(month))).maintenanceFee);

    it('is approved by vote, then applied by the shift administrator from the month voted or later', async () => {
      await expect(proposeFee(admin)).rejects.toThrow(withCode('SHIFT_ADMIN_ONLY'));
      const { id } = await proposeFee(owner(401));
      await publish(owner(401), id);
      for (const unit of [101, 102, 201, 202, 301, 302]) await vote(unit, id);

      const approved = await read(owner(501), id);
      expect(approved.reform).toMatchObject({ status: 'APPROVED', appliedFrom: null });
      expect(approved.currentValue).toBe(70_000);
      expect(approved.can.apply).toBe(false);
      expect((await read(owner(401), id)).can.apply).toBe(true);
      // The vote only approved it: nothing changes until it is applied.
      expect(await fee('2027-01')).toBe('700.00');
      expect((await documents.load('HOUSE_RULES')).current?.number).toBe(1);
      const toApply = (actor: Actor) => new ReformsToApply(reforms, access()).execute(actor);
      expect((await toApply(owner(401))).map((reform) => reform.id)).toEqual([id]);
      expect(await toApply(owner(501))).toEqual([]);

      await expect(apply(owner(501), id)).rejects.toThrow(withCode('SHIFT_ADMIN_ONLY'));
      await expect(apply(owner(401), id, '2026-12')).rejects.toThrow(
        withCode('REFORM_APPLY_TOO_EARLY'),
      );
      await apply(owner(401), id, '2027-02');

      expect(await fee('2027-01')).toBe('700.00');
      expect(await fee('2027-02')).toBe('750.00');
      const rate = (await rates.load())?.historyOf('maintenanceFee').at(-1);
      expect(rate).toMatchObject({
        reformId: id,
        agreement: {
          on: LocalDate.parse('2026-12-02'),
          summary: 'Votación «Cuota a $750»: 6 de los 10 deptos a favor',
        },
      });
      expect(audit.actions.slice(-2)).toEqual(['RATE_CHANGE_SCHEDULED', 'REFORM_APPLIED']);
      expect(await toApply(owner(401))).toEqual([]);

      // Applied from the wrong month: taken back, and applied again from the one voted.
      await unapply(owner(401), id);
      expect(await fee('2027-02')).toBe('700.00');
      await apply(owner(401), id);
      expect(await fee('2027-01')).toBe('750.00');
      expect((await read(owner(401), id)).reform.appliedFrom).toEqual(YearMonth.parse('2027-01'));
    });

    it('opens its vote with the rules in force, as voted', async () => {
      await applyVoted().execute(owner(401), {
        parameter: 'votingDays',
        from: YearMonth.parse('2026-12'),
        value: 20,
        agreedOn: LocalDate.parse('2026-12-01'),
        agreement: 'Votación «Plazo de 20 días»: 7 de los 10 deptos a favor',
        reformId: '6b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e',
      });

      const id = await opened();

      expect(String((await read(owner(501), id)).reform.closesOn)).toBe('2026-12-22');
    });
  });
});
