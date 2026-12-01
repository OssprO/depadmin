import type { LocalDate, UnitNumber } from '../../../shared-kernel/index.js';
import type { DocumentKind } from './governing-document.js';
import type { Reform, ReformVote } from './reform.js';

/** Port: the reforms and their votes. */
export interface ReformRepository {
  add(reform: Reform): Promise<void>;
  /** Its content and status; votes go through `addVote` and `clearVotes`. */
  save(reform: Reform): Promise<void>;
  findById(id: string): Promise<Reform | null>;
  /**
   * Holds the reform until the current unit of work ends: votes on one reform are counted
   * one at a time, so two of them cannot both be the sixth.
   */
  lock(id: string): Promise<void>;
  /** Every reform of a document, newest first. */
  listOf(kind: DocumentKind): Promise<Reform[]>;
  /** Every reform of a parameter, newest first. */
  parameterReforms(): Promise<Reform[]>;
  /** Approved parameter changes not applied yet, oldest first. */
  toApply(): Promise<Reform[]>;
  /** Those still to decide of a document: drafts, votes under way, outdated. */
  openOf(kind: DocumentKind): Promise<Reform[]>;
  /** Votes still open whose last day is before `today`. */
  closedBefore(today: LocalDate): Promise<Reform[]>;
  /** Votes open on `today` that the depto has not voted in. */
  awaiting(unit: UnitNumber, today: LocalDate): Promise<Reform[]>;
  /** One vote; a second of the same depto breaks the key (`ALREADY_VOTED`). */
  addVote(reformId: string, vote: ReformVote): Promise<void>;
  clearVotes(reformId: string): Promise<void>;
}

export const REFORM_REPOSITORY = Symbol('ReformRepository');
