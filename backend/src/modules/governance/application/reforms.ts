import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  type ChangeAuthor,
  CLOCK,
  type Clock,
  creationOf,
  type Instant,
  type LocalDate,
  NotFoundError,
  OUTBOX,
  type Outbox,
  SHIFT_ROSTER,
  type ShiftRoster,
  SYSTEM_ACTOR,
  trackChanges,
  UNIT_OF_WORK,
  type UnitNumber,
  type UnitOfWork,
  WriteAccessPolicy,
  type YearMonth,
  DomainError,
} from '../../../shared-kernel/index.js';
import { EmailRecipients } from '../../identity/application/index.js';
import {
  ApplyVotedChange,
  GetRates,
  GetVotingRules,
  WithdrawVotedChange,
} from '../../settings/application/index.js';
import { ListUnits, UnitStatuses } from '../../units/application/index.js';
import {
  DOCUMENT_REPOSITORY,
  type DocumentKind,
  type DocumentRepository,
  type ParameterChange,
  type ParameterName,
  REFORM_REPOSITORY,
  Reform,
  type ReformContent,
  type ReformRepository,
  type Tally,
  tallyOf,
  type VotingRules,
} from '../domain/index.js';
import { DOCUMENT_AUDIT, DocumentAuditAction } from './document-audit.js';
import { REFORM_AUDIT, ReformAuditAction, VOTE_AUDIT } from './reform-audit.js';
import { reformDecidedEmail, reformPublishedEmail } from './reform-emails.js';

/**
 * Port: the majority and the days to vote, as in force on a day: settings keeps them, and the
 * building votes them (question 30). A reform keeps those of the day it is published.
 */
export interface VotingRulesSource {
  on(day: LocalDate): Promise<VotingRules>;
}

export const VOTING_RULES = Symbol('VotingRules');

/** The rules of the votes as settings keeps them. */
@Injectable()
export class VotingRulesFromSettings implements VotingRulesSource {
  constructor(private readonly rules: GetVotingRules) {}

  on(day: LocalDate): Promise<VotingRules> {
    return this.rules.on(day);
  }
}

/** A parameter's value in force on a day, to set beside the one a reform proposes. */
@Injectable()
export class CurrentParameters {
  constructor(
    private readonly rates: GetRates,
    private readonly rules: GetVotingRules,
  ) {}

  async valueOf(parameter: ParameterName, day: LocalDate): Promise<number | null> {
    if (parameter === 'votingMajority') return (await this.rules.on(day)).majority;
    if (parameter === 'votingDays') return (await this.rules.on(day)).days;
    try {
      return (await this.rates.forMonth(day.yearMonth))[parameter].centavos;
    } catch (error) {
      if (error instanceof DomainError) return null;
      throw error;
    }
  }
}

/**
 * Holds what a reform's step changes, until its unit of work ends: the document first (an
 * approval adds a version), then the reform's row. Always in that order, so nothing waits the
 * other way round.
 */
async function hold(
  documents: DocumentRepository,
  reforms: ReformRepository,
  reform: Reform,
): Promise<void> {
  if (reform.kind) await documents.lock(reform.kind);
  await reforms.lock(reform.id);
}

const policy = new WriteAccessPolicy();

/** A reform as it is listed: with its count. */
export interface ReformView {
  readonly reform: Reform;
  readonly tally: Tally;
}

/** A reform to read: what it changes, how each depto voted, and what the reader may do. */
export interface ReformDetail extends ReformView {
  /** A document's: the text it starts from, and the version it became. */
  readonly baseText: string | null;
  readonly resultingVersion: number | null;
  /** A parameter's: its value in force today. */
  readonly currentValue: number | null;
  /** The deptos that can vote today. */
  readonly active: readonly UnitNumber[];
  readonly can: {
    readonly edit: boolean;
    readonly publish: boolean;
    readonly withdraw: boolean;
    readonly update: boolean;
    readonly vote: boolean;
    readonly apply: boolean;
    readonly unapply: boolean;
  };
}

/** Who holds the shift today, which deptos can vote, and finding a reform the actor sees. */
@Injectable()
export class ReformAccess {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(SHIFT_ROSTER) private readonly roster: ShiftRoster,
    private readonly units: ListUnits,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** The shift administrator: only they propose (question 27, ADR-0031). */
  async governs(actor: Actor): Promise<boolean> {
    const today = this.clock.today();
    const responsibility = await this.roster.responsibilityFor(today.yearMonth);
    return policy.governs({ actor, today, responsibility });
  }

  async assertGoverns(actor: Actor): Promise<void> {
    const today = this.clock.today();
    const responsibility = await this.roster.responsibilityFor(today.yearMonth);
    policy.assertGoverns({ actor, today, responsibility });
  }

  /** The deptos active this month: they vote; the others count as not approving. */
  async activeUnits(): Promise<UnitNumber[]> {
    return new UnitStatuses(await this.units.execute()).activeIn(this.clock.today().yearMonth);
  }

  /** A reform the actor may see; a draft is only its proposer's. */
  async find(actor: Actor | null, id: string): Promise<Reform> {
    const reform = await this.reforms.findById(id);
    if (!reform || (actor && !reform.visibleTo(actor))) {
      throw new NotFoundError('REFORM_NOT_FOUND', `Reform ${id} not found`);
    }
    return reform;
  }
}

/**
 * Settles a decided vote (ADR-0038). Approved: the reform becomes the document's next
 * version, every other open reform of the document is outdated, and the result goes by
 * email. Rejected: only the result. Runs inside the unit of work that decided it, with the
 * document held.
 */
@Injectable()
export class ReformDecision {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly recipients: EmailRecipients,
    @Inject(OUTBOX) private readonly outbox: Outbox,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async settle(
    reform: Reform,
    outcome: 'APPROVED' | 'REJECTED',
    tally: Tally,
    author: ChangeAuthor,
    today: LocalDate,
    now: Instant,
  ): Promise<void> {
    const tracked = trackChanges(REFORM_AUDIT, reform);
    let version: number | null = null;
    if (outcome === 'APPROVED' && reform.target === 'DOCUMENT') {
      const part = reform.documentPart();
      const document = await this.documents.load(part.kind);
      const adopted = document.adopt(
        { ...part, id: reform.id, title: reform.title, proposedBy: reform.proposedBy },
        today,
        now,
      );
      await this.documents.addVersion(adopted);
      await this.audit.record(
        author,
        creationOf(DOCUMENT_AUDIT, DocumentAuditAction.ADDED, adopted),
      );
      version = adopted.number;
      reform.approve(today, now);
      await this.outdateOthers(part.kind, reform.id);
    } else if (outcome === 'APPROVED') {
      // A parameter's change waits for the shift administrator to apply it.
      reform.approve(today, now);
    } else {
      reform.reject(today, now);
    }
    await this.reforms.save(reform);
    await this.audit.record(
      author,
      tracked.change(
        outcome === 'APPROVED' ? ReformAuditAction.APPROVED : ReformAuditAction.REJECTED,
      ),
    );
    for (const recipient of await this.recipients.of('VOTES')) {
      await this.outbox.enqueue(reformDecidedEmail(reform, tally, version, recipient, now));
    }
  }

  /** The others start from a text no longer in force: their proposers update them. */
  private async outdateOthers(kind: DocumentKind, approved: string): Promise<void> {
    for (const other of await this.reforms.openOf(kind)) {
      if (other.id === approved || other.status === 'OUTDATED') continue;
      const tracked = trackChanges(REFORM_AUDIT, other);
      other.outdate();
      await this.reforms.save(other);
      if (other.publishedAt) {
        await this.audit.record(SYSTEM_ACTOR, tracked.change(ReformAuditAction.OUTDATED));
      }
    }
  }
}

/** A document's reforms, newest first; a draft only to its proposer. Everyone reads them. */
@Injectable()
export class ListReforms {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
  ) {}

  async execute(
    actor: Actor,
    kind: DocumentKind,
  ): Promise<{ readonly canPropose: boolean; readonly reforms: ReformView[] }> {
    const [reforms, document, active, governs] = await Promise.all([
      this.reforms.listOf(kind),
      this.documents.load(kind),
      this.access.activeUnits(),
      this.access.governs(actor),
    ]);
    return {
      canPropose: governs && document.current !== null,
      reforms: reforms
        .filter((reform) => reform.visibleTo(actor))
        .map((reform) => ({ reform, tally: tallyOf(reform.votes, active) })),
    };
  }
}

/** One reform: its text against the one it starts from, and every depto's vote. */
@Injectable()
export class ReadReform {
  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    private readonly parameters: CurrentParameters,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, id: string): Promise<ReformDetail> {
    const reform = await this.access.find(actor, id);
    const today = this.clock.today();
    const [document, active, governs, currentValue] = await Promise.all([
      reform.kind ? this.documents.load(reform.kind) : null,
      this.access.activeUnits(),
      this.access.governs(actor),
      reform.change ? this.parameters.valueOf(reform.change.parameter, today) : null,
    ]);
    const proposer = reform.isProposer(actor);
    const unit = actor.role === 'OWNER' ? actor.unit : null;
    const canVote =
      reform.status === 'VOTING' &&
      !reform.hasClosed(today) &&
      unit !== null &&
      active.some((other) => other.value === unit.value) &&
      !reform.votes.some((vote) => vote.unit.value === unit.value);
    return {
      reform,
      tally: tallyOf(reform.votes, active),
      baseText:
        document && reform.baseVersion !== null ? document.version(reform.baseVersion).text : null,
      resultingVersion:
        document?.versions.find((version) => version.reformId === reform.id)?.number ?? null,
      currentValue,
      active,
      can: {
        edit: proposer && governs && reform.status === 'DRAFT' && reform.target === 'DOCUMENT',
        publish: proposer && governs && reform.status === 'DRAFT',
        withdraw: proposer && reform.isOpen,
        update: proposer && reform.status === 'OUTDATED',
        vote: canVote,
        apply: governs && reform.awaitsApplying,
        unapply: governs && reform.appliedAt !== null,
      },
    };
  }
}

/**
 * The shift administrator drafts a reform from the version in force (question 27). A draft
 * is theirs alone, so it is not audited until it is published.
 */
@Injectable()
export class ProposeReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, kind: DocumentKind, content: ReformContent): Promise<Reform> {
    await this.access.assertGoverns(actor);
    const proposer = actor as Extract<Actor, { role: 'OWNER' }>;
    const current = (await this.documents.load(kind)).current;
    if (!current) throw new NotFoundError('DOCUMENT_NOT_FOUND', `${kind} has no version yet`);
    const reform = Reform.propose(
      randomUUID(),
      kind,
      current.number,
      content,
      proposer,
      this.clock.now(),
    );
    await this.reforms.add(reform);
    return reform;
  }
}

/** Its proposer rewrites a draft, while they hold the shift. */
@Injectable()
export class EditReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    private readonly access: ReformAccess,
  ) {}

  async execute(actor: Actor, id: string, content: ReformContent): Promise<void> {
    await this.access.assertGoverns(actor);
    const reform = await this.access.find(actor, id);
    reform.edit(actor, content);
    await this.reforms.save(reform);
  }
}

/**
 * Its proposer, holding the shift, opens the vote: it keeps the majority and days in force
 * that day, everyone sees it from then on, and the owners get an email.
 */
@Injectable()
export class PublishReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    @Inject(VOTING_RULES) private readonly rules: VotingRulesSource,
    private readonly access: ReformAccess,
    private readonly recipients: EmailRecipients,
    @Inject(OUTBOX) private readonly outbox: Outbox,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.access.assertGoverns(actor);
    const today = this.clock.today();
    const now = this.clock.now();
    const rules = await this.rules.on(today);
    await this.unitOfWork.run(async () => {
      await hold(this.documents, this.reforms, await this.access.find(actor, id));
      const reform = await this.access.find(actor, id);
      if (reform.kind) {
        const current = (await this.documents.load(reform.kind)).current;
        // Another reform approved meanwhile would have outdated it; this is the race's guard.
        if (current?.number !== reform.baseVersion) {
          throw new NotFoundError('REFORM_NOT_FOUND', `Reform ${id} starts from an old version`);
        }
      }
      reform.publish(actor, rules, today, now);
      await this.reforms.save(reform);
      await this.audit.record(actor, creationOf(REFORM_AUDIT, ReformAuditAction.PUBLISHED, reform));
      for (const recipient of await this.recipients.among('VOTES', { roles: ['OWNER'] })) {
        await this.outbox.enqueue(reformPublishedEmail(reform, recipient, now));
      }
    });
  }
}

/**
 * A depto's vote, by its owner: once, and never changed (question 28). The sixth in favor
 * approves the reform there and then; the vote that leaves it out of reach rejects it.
 * Votes on a document are counted one at a time.
 */
@Injectable()
export class CastVote {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    private readonly decision: ReformDecision,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, id: string, inFavor: boolean): Promise<void> {
    const today = this.clock.today();
    const now = this.clock.now();
    const active = await this.access.activeUnits();
    await this.unitOfWork.run(async () => {
      await hold(this.documents, this.reforms, await this.access.find(actor, id));
      const reform = await this.access.find(actor, id);
      const { vote, outcome } = reform.vote(actor, inFavor, active, today, now);
      await this.reforms.addVote(reform.id, vote);
      await this.audit.record(
        actor,
        creationOf(VOTE_AUDIT, ReformAuditAction.VOTE_CAST, { reform, vote }),
      );
      if (outcome) {
        await this.decision.settle(
          reform,
          outcome,
          tallyOf(reform.votes, active),
          actor,
          today,
          now,
        );
      }
    });
  }
}

/** Its proposer takes it back while it is not decided; once published, the log keeps it. */
@Injectable()
export class WithdrawReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    private readonly access: ReformAccess,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.reforms.lock(id);
      const reform = await this.access.find(actor, id);
      const tracked = trackChanges(REFORM_AUDIT, reform);
      reform.withdraw(actor, this.clock.today(), this.clock.now());
      await this.reforms.save(reform);
      if (reform.publishedAt) {
        await this.audit.record(actor, tracked.change(ReformAuditAction.WITHDRAWN));
      }
    });
  }
}

/**
 * Its proposer moves an outdated reform onto the version in force: a draft again, its votes
 * gone, to be published and voted anew. Its text stays as written: the proposer compares it
 * with the new version and edits it.
 */
@Injectable()
export class UpdateReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await hold(this.documents, this.reforms, await this.access.find(actor, id));
      const reform = await this.access.find(actor, id);
      const { kind } = reform.documentPart();
      const current = (await this.documents.load(kind)).current;
      if (!current) throw new NotFoundError('DOCUMENT_NOT_FOUND', `${kind} has no version`);
      const published = reform.publishedAt !== null;
      const tracked = trackChanges(REFORM_AUDIT, reform);
      reform.update(actor, current.number);
      await this.reforms.save(reform);
      await this.reforms.clearVotes(reform.id);
      if (published) await this.audit.record(actor, tracked.change(ReformAuditAction.UPDATED));
    });
  }
}

/** What the caller's depto has yet to vote on: for _Pendientes_ on the home. */
@Injectable()
export class PendingVotes {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    private readonly access: ReformAccess,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor): Promise<Reform[]> {
    if (actor.role !== 'OWNER') return [];
    const unit = actor.unit;
    const active = await this.access.activeUnits();
    if (!active.some((other) => other.value === unit.value)) return [];
    return this.reforms.awaiting(unit, this.clock.today());
  }
}

/**
 * The daily job's task: a vote past its last day is decided as it stands; without the
 * majority, it is rejected. Recorded under the system, as nobody acted.
 */
@Injectable()
export class CloseReforms {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    private readonly decision: ReformDecision,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const today = this.clock.today();
    const now = this.clock.now();
    const active = await this.access.activeUnits();
    let closed = 0;
    for (const found of await this.reforms.closedBefore(today)) {
      await this.unitOfWork.run(async () => {
        await hold(this.documents, this.reforms, found);
        const reform = await this.access.find(null, found.id);
        if (!reform.hasClosed(today)) return;
        const tally = tallyOf(reform.votes, active);
        const outcome = reform.outcome(active) === 'APPROVED' ? 'APPROVED' : 'REJECTED';
        await this.decision.settle(reform, outcome, tally, SYSTEM_ACTOR, today, now);
        closed += 1;
      });
    }
    return closed;
  }
}

/**
 * The shift administrator proposes a parameter's new value from a month (phase 27b): a rate
 * or a rule of the votes. Voted like any reform; approved, the shift administrator applies it.
 */
@Injectable()
export class ProposeParameterChange {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    private readonly access: ReformAccess,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    actor: Actor,
    content: { readonly title: string; readonly reason: string },
    change: ParameterChange,
  ): Promise<Reform> {
    await this.access.assertGoverns(actor);
    const proposer = actor as Extract<Actor, { role: 'OWNER' }>;
    const reform = Reform.proposeChange(
      randomUUID(),
      content,
      change,
      proposer,
      this.clock.today(),
      this.clock.now(),
    );
    await this.reforms.add(reform);
    return reform;
  }
}

/** The parameters' reforms, newest first; a draft only to its proposer. */
@Injectable()
export class ListParameterReforms {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    private readonly access: ReformAccess,
  ) {}

  async execute(
    actor: Actor,
  ): Promise<{ readonly canPropose: boolean; readonly reforms: ReformView[] }> {
    const [reforms, active, governs] = await Promise.all([
      this.reforms.parameterReforms(),
      this.access.activeUnits(),
      this.access.governs(actor),
    ]);
    return {
      canPropose: governs,
      reforms: reforms
        .filter((reform) => reform.visibleTo(actor))
        .map((reform) => ({ reform, tally: tallyOf(reform.votes, active) })),
    };
  }
}

/** The approved parameter changes waiting to be applied: for the shift administrator. */
@Injectable()
export class ReformsToApply {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    private readonly access: ReformAccess,
  ) {}

  async execute(actor: Actor): Promise<Reform[]> {
    if (!(await this.access.governs(actor))) return [];
    return this.reforms.toApply();
  }
}

/**
 * The shift administrator applies an approved parameter change, from the month voted or a
 * later one not opened yet (ADR-0038): the vote only approved it. Settings records it with
 * the vote as its agreement.
 */
@Injectable()
export class ApplyReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    private readonly record: ApplyVotedChange,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, id: string, from: YearMonth): Promise<void> {
    await this.access.assertGoverns(actor);
    const active = await this.access.activeUnits();
    await this.unitOfWork.run(async () => {
      await hold(this.documents, this.reforms, await this.access.find(actor, id));
      const reform = await this.access.find(actor, id);
      const tracked = trackChanges(REFORM_AUDIT, reform);
      reform.apply(from, this.clock.now());
      const change = reform.change;
      if (!change || !reform.decidedOn) throw new NotFoundError('REFORM_NOT_FOUND', id);
      const { inFavor } = tallyOf(reform.votes, active);
      await this.record.execute(actor, {
        parameter: change.parameter,
        from,
        value: change.value,
        agreedOn: reform.decidedOn,
        agreement: `Votación «${reform.title}»: ${inFavor} de los 10 deptos a favor`,
        reformId: reform.id,
      });
      await this.reforms.save(reform);
      await this.audit.record(actor, tracked.change(ReformAuditAction.APPLIED));
    });
  }
}

/**
 * The shift administrator takes an application back while its month has not started to count,
 * e.g. from the wrong month: the reform is approved again, to apply anew.
 */
@Injectable()
export class UnapplyReform {
  constructor(
    @Inject(REFORM_REPOSITORY) private readonly reforms: ReformRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documents: DocumentRepository,
    private readonly access: ReformAccess,
    private readonly withdraw: WithdrawVotedChange,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.access.assertGoverns(actor);
    await this.unitOfWork.run(async () => {
      await hold(this.documents, this.reforms, await this.access.find(actor, id));
      const reform = await this.access.find(actor, id);
      const { change, appliedFrom } = reform;
      if (!change || !appliedFrom) throw new NotFoundError('REFORM_NOT_FOUND', id);
      const tracked = trackChanges(REFORM_AUDIT, reform);
      await this.withdraw.execute(actor, change.parameter, appliedFrom, reform.id);
      reform.unapply();
      await this.reforms.save(reform);
      await this.audit.record(actor, tracked.change(ReformAuditAction.UNAPPLIED));
    });
  }
}
