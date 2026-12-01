// In-memory adapters for the governance specs. Excluded from the build.
import { ConflictError, type LocalDate, type UnitNumber } from '../../../shared-kernel/index.js';
import {
  DEFAULT_VOTING_RULES,
  type DocumentKind,
  type DocumentRepository,
  type DocumentVersion,
  GoverningDocument,
  Reform,
  type ReformRepository,
  type ReformVote,
  type VotingRules,
} from '../domain/index.js';
import type { DocumentRenderer, PrintedDocument } from './documents.js';
import type { VotingRulesSource } from './reforms.js';

export class InMemoryDocumentRepository implements DocumentRepository {
  readonly versions: DocumentVersion[] = [];
  locks = 0;

  load(kind: DocumentKind): Promise<GoverningDocument> {
    return Promise.resolve(
      GoverningDocument.of(
        kind,
        this.versions.filter((version) => version.kind === kind),
      ),
    );
  }

  saveInitial(version: DocumentVersion): Promise<void> {
    const at = this.versions.findIndex((v) => v.kind === version.kind && v.number === 1);
    if (at >= 0) this.versions[at] = version;
    else this.versions.push(version);
    return Promise.resolve();
  }

  addVersion(version: DocumentVersion): Promise<void> {
    this.versions.push(version);
    return Promise.resolve();
  }

  lock(): Promise<void> {
    this.locks++;
    return Promise.resolve();
  }
}

/**
 * Reforms kept as their snapshots, so a use case that throws after changing one in memory
 * leaves the stored one as it was, as a rolled-back transaction would.
 */
export class InMemoryReformRepository implements ReformRepository {
  private readonly rows = new Map<string, Reform>();

  private copy(reform: Reform): Reform {
    return Reform.restore({
      ...this.propsOf(reform),
      votes: [...(this.rows.get(reform.id)?.votes ?? [])],
    });
  }

  add(reform: Reform): Promise<void> {
    this.rows.set(reform.id, Reform.restore({ ...this.propsOf(reform), votes: [] }));
    return Promise.resolve();
  }

  save(reform: Reform): Promise<void> {
    const votes = this.rows.get(reform.id)?.votes ?? [];
    this.rows.set(reform.id, Reform.restore({ ...this.propsOf(reform), votes: [...votes] }));
    return Promise.resolve();
  }

  private propsOf(reform: Reform) {
    return {
      id: reform.id,
      target: reform.target,
      kind: reform.kind,
      baseVersion: reform.baseVersion,
      title: reform.title,
      reason: reform.reason,
      text: reform.text,
      change: reform.change,
      appliedAt: reform.appliedAt,
      appliedFrom: reform.appliedFrom,
      status: reform.status,
      proposedBy: reform.proposedBy,
      proposerUnit: reform.proposerUnit,
      createdAt: reform.createdAt,
      publishedAt: reform.publishedAt,
      closesOn: reform.closesOn,
      majority: reform.majority,
      decidedAt: reform.decidedAt,
      decidedOn: reform.decidedOn,
    };
  }

  findById(id: string): Promise<Reform | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found ? this.copy(found) : null);
  }

  lock(): Promise<void> {
    return Promise.resolve();
  }

  private all(): Reform[] {
    return [...this.rows.values()].map((reform) => this.copy(reform));
  }

  listOf(kind: DocumentKind): Promise<Reform[]> {
    return Promise.resolve(
      this.all()
        .filter((reform) => reform.kind === kind)
        .reverse(),
    );
  }

  parameterReforms(): Promise<Reform[]> {
    return Promise.resolve(
      this.all()
        .filter((reform) => reform.target === 'PARAMETER')
        .reverse(),
    );
  }

  toApply(): Promise<Reform[]> {
    return Promise.resolve(this.all().filter((reform) => reform.awaitsApplying));
  }

  openOf(kind: DocumentKind): Promise<Reform[]> {
    return Promise.resolve(this.all().filter((reform) => reform.kind === kind && reform.isOpen));
  }

  closedBefore(today: LocalDate): Promise<Reform[]> {
    return Promise.resolve(
      this.all().filter(
        (reform) =>
          reform.status === 'VOTING' && reform.closesOn !== null && reform.closesOn.isBefore(today),
      ),
    );
  }

  awaiting(unit: UnitNumber, today: LocalDate): Promise<Reform[]> {
    return Promise.resolve(
      this.all().filter(
        (reform) =>
          reform.status === 'VOTING' &&
          reform.closesOn !== null &&
          !reform.closesOn.isBefore(today) &&
          !reform.votes.some((vote) => vote.unit.value === unit.value),
      ),
    );
  }

  addVote(reformId: string, vote: ReformVote): Promise<void> {
    const stored = this.rows.get(reformId);
    if (!stored) return Promise.reject(new Error(`No reform ${reformId}`));
    if (stored.votes.some((other) => other.unit.value === vote.unit.value)) {
      return Promise.reject(new ConflictError('ALREADY_VOTED', 'Already voted'));
    }
    this.rows.set(
      reformId,
      Reform.restore({ ...this.propsOf(stored), votes: [...stored.votes, vote] }),
    );
    return Promise.resolve();
  }

  clearVotes(reformId: string): Promise<void> {
    const stored = this.rows.get(reformId);
    if (stored) this.rows.set(reformId, Reform.restore({ ...this.propsOf(stored), votes: [] }));
    return Promise.resolve();
  }
}

/** The rules of phase 27a, or others for a spec. */
export class StaticVotingRules implements VotingRulesSource {
  constructor(private readonly rules: VotingRules = DEFAULT_VOTING_RULES) {}

  on(): Promise<VotingRules> {
    return Promise.resolve(this.rules);
  }
}

/** Keeps what it is asked to print; the bytes just name the document. */
export class RecordingDocumentRenderer implements DocumentRenderer {
  readonly printed: PrintedDocument[] = [];

  render(document: PrintedDocument): Promise<Uint8Array> {
    this.printed.push(document);
    return Promise.resolve(new TextEncoder().encode(document.version.kind));
  }
}
