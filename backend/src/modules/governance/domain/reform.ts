import {
  type Actor,
  ConflictError,
  ForbiddenError,
  type Instant,
  type LocalDate,
  UnitNumber,
  ValidationError,
} from '../../../shared-kernel/index.js';
import { checkedReason, checkedText, type DocumentKind } from './governing-document.js';

export const REFORM_TITLE_MAX_LENGTH = 100;

/** The rules until the building votes others (question 22): 6 of the 10 deptos, 15 days. */
export const DEFAULT_VOTING_RULES = { majority: 6, days: 15 } as const;

/** All the deptos count, the inactive too: a depto that does not vote did not approve. */
export const UNIT_COUNT = UnitNumber.all().length;

/**
 * - `DRAFT`: its proposer is still writing it; nobody else sees it.
 * - `VOTING`: published, open to the owners' votes until it closes.
 * - `APPROVED`: reached the majority; it is the document's new version.
 * - `REJECTED`: could no longer reach the majority, or closed without it.
 * - `WITHDRAWN`: its proposer took it back.
 * - `OUTDATED`: another reform of the document was approved first; its proposer updates it.
 */
export type ReformStatus = 'DRAFT' | 'VOTING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | 'OUTDATED';

export interface ReformContent {
  readonly title: string;
  /** Why it is proposed. */
  readonly reason: string;
  /** The document's whole new text. */
  readonly text: string;
}

/** A depto's vote, by its owner: public, and never changed. */
export interface ReformVote {
  readonly unit: UnitNumber;
  readonly userId: string;
  readonly inFavor: boolean;
  readonly votedAt: Instant;
}

/** What decides a vote, fixed when a reform is published. */
export interface VotingRules {
  /** Deptos in favor needed, of the ten. */
  readonly majority: number;
  /** Days to vote after the day it is published. */
  readonly days: number;
}

export interface ReformProps extends ReformContent {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly baseVersion: number;
  readonly status: ReformStatus;
  readonly proposedBy: string;
  readonly proposerUnit: UnitNumber;
  readonly createdAt: Instant;
  readonly publishedAt: Instant | null;
  /** The last day to vote. */
  readonly closesOn: LocalDate | null;
  readonly majority: number | null;
  readonly decidedAt: Instant | null;
  readonly votes: readonly ReformVote[];
}

export interface Tally {
  readonly inFavor: number;
  readonly against: number;
  /** Active deptos that have not voted. */
  readonly pending: number;
  /** Deptos that cannot vote. */
  readonly inactive: number;
}

const sameUnit = (a: UnitNumber, b: UnitNumber) => a.value === b.value;

/** The count of a vote, given the deptos that can vote. */
export function tallyOf(votes: readonly ReformVote[], active: readonly UnitNumber[]): Tally {
  const inFavor = votes.filter((vote) => vote.inFavor).length;
  return {
    inFavor,
    against: votes.length - inFavor,
    pending: active.filter((unit) => !votes.some((vote) => sameUnit(vote.unit, unit))).length,
    inactive: UNIT_COUNT - active.length,
  };
}

/**
 * Whether a vote is decided (pure, ADR-0038): approved as soon as the majority is in favor;
 * rejected as soon as it can no longer get there, counting only the deptos that may still
 * vote; open otherwise.
 */
export function outcomeOf(tally: Tally, majority: number): 'APPROVED' | 'REJECTED' | null {
  if (tally.inFavor >= majority) return 'APPROVED';
  if (tally.inFavor + tally.pending < majority) return 'REJECTED';
  return null;
}

/** Only an owner votes, for their depto (question 26): not a reader, not the superadmin. */
export function voterOf(actor: Actor): UnitNumber {
  if (actor.role === 'READER') {
    throw new ForbiddenError('READ_ONLY', `User ${actor.userId} can only read`);
  }
  if (actor.role !== 'OWNER') {
    throw new ForbiddenError('OWNERS_VOTE', `User ${actor.userId} is not the owner of a depto`);
  }
  return actor.unit;
}

function checked(content: ReformContent): ReformContent {
  const title = content.title.trim();
  if (title === '' || title.length > REFORM_TITLE_MAX_LENGTH) {
    throw new ValidationError(
      'REFORM_TITLE_INVALID',
      `The title must have 1 to ${REFORM_TITLE_MAX_LENGTH} characters`,
    );
  }
  return { title, reason: checkedReason(content.reason), text: checkedText(content.text) };
}

const notFound = (id: string) =>
  new ConflictError('REFORM_NOT_OPEN', `Reform ${id} is not open to that`);

/**
 * A proposed new version of a document (phase 27, ADR-0038), «like Git»: it starts from the
 * version in force, its proposer writes it as a draft, and once published the owners vote
 * on it, one vote per depto. Approved, it becomes the next version; if another reform of
 * the same document gets there first, it is outdated, and its proposer updates it on the new
 * text, which starts its vote again.
 */
export class Reform {
  private constructor(private props: ReformProps) {}

  static restore(props: ReformProps): Reform {
    return new Reform(props);
  }

  static propose(
    id: string,
    kind: DocumentKind,
    baseVersion: number,
    content: ReformContent,
    proposer: { readonly userId: string; readonly unit: UnitNumber },
    now: Instant,
  ): Reform {
    return new Reform({
      id,
      kind,
      baseVersion,
      ...checked(content),
      status: 'DRAFT',
      proposedBy: proposer.userId,
      proposerUnit: proposer.unit,
      createdAt: now,
      publishedAt: null,
      closesOn: null,
      majority: null,
      decidedAt: null,
      votes: [],
    });
  }

  get id(): string {
    return this.props.id;
  }
  get kind(): DocumentKind {
    return this.props.kind;
  }
  get baseVersion(): number {
    return this.props.baseVersion;
  }
  get title(): string {
    return this.props.title;
  }
  get reason(): string {
    return this.props.reason;
  }
  get text(): string {
    return this.props.text;
  }
  get status(): ReformStatus {
    return this.props.status;
  }
  get proposedBy(): string {
    return this.props.proposedBy;
  }
  get proposerUnit(): UnitNumber {
    return this.props.proposerUnit;
  }
  get createdAt(): Instant {
    return this.props.createdAt;
  }
  get publishedAt(): Instant | null {
    return this.props.publishedAt;
  }
  get closesOn(): LocalDate | null {
    return this.props.closesOn;
  }
  get majority(): number | null {
    return this.props.majority;
  }
  get decidedAt(): Instant | null {
    return this.props.decidedAt;
  }
  get votes(): readonly ReformVote[] {
    return this.props.votes;
  }

  /** The owner of the depto that proposed it. */
  isProposer(actor: Actor): boolean {
    return actor.role === 'OWNER' && sameUnit(actor.unit, this.props.proposerUnit);
  }

  /** A draft is its proposer's; once published, everyone reads it and its votes. */
  visibleTo(actor: Actor): boolean {
    return this.props.publishedAt !== null || this.isProposer(actor);
  }

  /** Still to be decided: a draft, a vote under way, or an outdated one to update. */
  get isOpen(): boolean {
    return ['DRAFT', 'VOTING', 'OUTDATED'].includes(this.props.status);
  }

  private assertProposer(actor: Actor): void {
    if (!this.isProposer(actor)) {
      throw new ForbiddenError(
        'REFORM_NOT_YOURS',
        `User ${actor.userId} did not propose reform ${this.props.id}`,
      );
    }
  }

  private assertStatus(...statuses: ReformStatus[]): void {
    if (!statuses.includes(this.props.status)) throw notFound(this.props.id);
  }

  /** Its proposer rewrites the draft. */
  edit(actor: Actor, content: ReformContent): void {
    this.assertProposer(actor);
    this.assertStatus('DRAFT');
    this.props = { ...this.props, ...checked(content) };
  }

  /** Opens the vote: everyone sees it, and the owners vote until its last day. */
  publish(actor: Actor, rules: VotingRules, today: LocalDate, now: Instant): void {
    this.assertProposer(actor);
    this.assertStatus('DRAFT');
    this.props = {
      ...this.props,
      status: 'VOTING',
      publishedAt: now,
      closesOn: today.plusDays(rules.days),
      majority: rules.majority,
    };
  }

  /**
   * A depto's vote. Returns the count, with the deptos that can vote today, and whether it
   * decided the reform; the caller approves or rejects it.
   */
  vote(
    actor: Actor,
    inFavor: boolean,
    active: readonly UnitNumber[],
    today: LocalDate,
    now: Instant,
  ): { readonly vote: ReformVote; readonly outcome: 'APPROVED' | 'REJECTED' | null } {
    const unit = voterOf(actor);
    this.assertStatus('VOTING');
    if (this.props.closesOn && today.isAfter(this.props.closesOn)) throw notFound(this.props.id);
    if (!active.some((other) => sameUnit(other, unit))) {
      throw new ForbiddenError('VOTE_UNIT_INACTIVE', `Depto ${unit.value} is inactive`);
    }
    if (this.props.votes.some((vote) => sameUnit(vote.unit, unit))) {
      throw new ConflictError('ALREADY_VOTED', `Depto ${unit.value} already voted`);
    }
    const vote: ReformVote = { unit, userId: actor.userId, inFavor, votedAt: now };
    this.props = { ...this.props, votes: [...this.props.votes, vote] };
    return { vote, outcome: outcomeOf(tallyOf(this.props.votes, active), this.majorityOrFail()) };
  }

  private majorityOrFail(): number {
    if (this.props.majority === null) throw notFound(this.props.id);
    return this.props.majority;
  }

  /** The outcome of the vote as it stands, with the deptos that can vote now. */
  outcome(active: readonly UnitNumber[]): 'APPROVED' | 'REJECTED' | null {
    if (this.props.status !== 'VOTING') return null;
    return outcomeOf(tallyOf(this.props.votes, active), this.majorityOrFail());
  }

  /** Its last day to vote went by. */
  hasClosed(today: LocalDate): boolean {
    return (
      this.props.status === 'VOTING' &&
      this.props.closesOn !== null &&
      today.isAfter(this.props.closesOn)
    );
  }

  approve(now: Instant): void {
    this.assertStatus('VOTING');
    this.props = { ...this.props, status: 'APPROVED', decidedAt: now };
  }

  reject(now: Instant): void {
    this.assertStatus('VOTING');
    this.props = { ...this.props, status: 'REJECTED', decidedAt: now };
  }

  /** Its proposer takes it back, while it is not decided. */
  withdraw(actor: Actor, now: Instant): void {
    this.assertProposer(actor);
    this.assertStatus('DRAFT', 'VOTING', 'OUTDATED');
    this.props = { ...this.props, status: 'WITHDRAWN', decidedAt: now };
  }

  /** Another reform of its document was approved: it starts from a text no longer in force. */
  outdate(): void {
    this.assertStatus('DRAFT', 'VOTING');
    this.props = { ...this.props, status: 'OUTDATED' };
  }

  /**
   * Its proposer moves it onto the version in force: a draft again, its votes gone (a new
   * text is voted anew) until it is published once more.
   */
  update(actor: Actor, baseVersion: number): void {
    this.assertProposer(actor);
    this.assertStatus('OUTDATED');
    this.props = {
      ...this.props,
      status: 'DRAFT',
      baseVersion,
      publishedAt: null,
      closesOn: null,
      majority: null,
      votes: [],
    };
  }
}
