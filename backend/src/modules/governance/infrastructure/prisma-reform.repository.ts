import { Injectable } from '@nestjs/common';
import { translateViolations } from '../../../platform/prisma/db-errors.js';
import {
  fromDbDate,
  fromDbInstant,
  fromDbMonth,
  toDbDate,
  toDbInstant,
  toDbMonth,
} from '../../../platform/prisma/db-values.js';
import type {
  Reform as ReformRow,
  ReformVote as VoteRow,
} from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { ConflictError, type LocalDate, UnitNumber } from '../../../shared-kernel/index.js';
import {
  type DocumentKind,
  isParameterName,
  Reform,
  type ReformRepository,
  type ReformVote,
} from '../domain/index.js';

const withVotes = { votes: { orderBy: { votedAt: 'asc' } } } as const;

@Injectable()
export class PrismaReformRepository implements ReformRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async add(reform: Reform): Promise<void> {
    await this.database.db.reform.create({
      data: {
        id: reform.id,
        target: reform.target,
        document: reform.kind,
        parameter: reform.change?.parameter ?? null,
        value: reform.change?.value ?? null,
        appliesFrom: reform.change && toDbMonth(reform.change.appliesFrom),
        proposedBy: reform.proposedBy,
        proposerUnit: reform.proposerUnit.value,
        createdAt: toDbInstant(reform.createdAt),
        ...changing(reform),
      },
    });
  }

  async save(reform: Reform): Promise<void> {
    await this.database.db.reform.update({ where: { id: reform.id }, data: changing(reform) });
  }

  async findById(id: string): Promise<Reform | null> {
    const row = await this.database.db.reform.findUnique({ where: { id }, include: withVotes });
    return row && toDomain(row);
  }

  async lock(id: string): Promise<void> {
    await this.database.db.$queryRaw`SELECT 1 FROM reform WHERE id = ${id}::uuid FOR UPDATE`;
  }

  async listOf(kind: DocumentKind): Promise<Reform[]> {
    const rows = await this.database.db.reform.findMany({
      where: { document: kind },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: withVotes,
    });
    return rows.map(toDomain);
  }

  async parameterReforms(): Promise<Reform[]> {
    const rows = await this.database.db.reform.findMany({
      where: { target: 'PARAMETER' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: withVotes,
    });
    return rows.map(toDomain);
  }

  async toApply(): Promise<Reform[]> {
    const rows = await this.database.db.reform.findMany({
      where: { target: 'PARAMETER', status: 'APPROVED', appliedAt: null },
      orderBy: { decidedAt: 'asc' },
      include: withVotes,
    });
    return rows.map(toDomain);
  }

  async openOf(kind: DocumentKind): Promise<Reform[]> {
    const rows = await this.database.db.reform.findMany({
      where: { document: kind, status: { in: ['DRAFT', 'VOTING', 'OUTDATED'] } },
      include: withVotes,
    });
    return rows.map(toDomain);
  }

  async closedBefore(today: LocalDate): Promise<Reform[]> {
    const rows = await this.database.db.reform.findMany({
      where: { status: 'VOTING', closesOn: { lt: toDbDate(today) } },
      orderBy: { closesOn: 'asc' },
      include: withVotes,
    });
    return rows.map(toDomain);
  }

  async awaiting(unit: UnitNumber, today: LocalDate): Promise<Reform[]> {
    const rows = await this.database.db.reform.findMany({
      where: {
        status: 'VOTING',
        closesOn: { gte: toDbDate(today) },
        votes: { none: { unit: unit.value } },
      },
      orderBy: { closesOn: 'asc' },
      include: withVotes,
    });
    return rows.map(toDomain);
  }

  async addVote(reformId: string, vote: ReformVote): Promise<void> {
    await translateViolations(
      () =>
        this.database.db.reformVote.create({
          data: {
            reformId,
            unit: vote.unit.value,
            userId: vote.userId,
            inFavor: vote.inFavor,
            votedAt: toDbInstant(vote.votedAt),
          },
        }),
      {
        reform_vote_pkey: () =>
          new ConflictError('ALREADY_VOTED', `Depto ${vote.unit.value} already voted`),
      },
    );
  }

  async clearVotes(reformId: string): Promise<void> {
    await this.database.db.reformVote.deleteMany({ where: { reformId } });
  }
}

/** What changes over a reform's life: its content while a draft, and its status. */
function changing(reform: Reform) {
  return {
    baseVersion: reform.baseVersion,
    title: reform.title,
    reason: reform.reason,
    text: reform.text,
    status: reform.status,
    publishedAt: reform.publishedAt && toDbInstant(reform.publishedAt),
    closesOn: reform.closesOn && toDbDate(reform.closesOn),
    majority: reform.majority,
    decidedAt: reform.decidedAt && toDbInstant(reform.decidedAt),
    decidedOn: reform.decidedOn && toDbDate(reform.decidedOn),
    appliedAt: reform.appliedAt && toDbInstant(reform.appliedAt),
    appliedFrom: reform.appliedFrom && toDbMonth(reform.appliedFrom),
  };
}

function toDomain(row: ReformRow & { votes: VoteRow[] }): Reform {
  const parameter = row.parameter !== null && isParameterName(row.parameter) ? row.parameter : null;
  return Reform.restore({
    id: row.id,
    target: row.target,
    kind: row.document,
    baseVersion: row.baseVersion,
    title: row.title,
    reason: row.reason,
    text: row.text,
    change:
      parameter && row.value !== null && row.appliesFrom
        ? { parameter, value: row.value, appliesFrom: fromDbMonth(row.appliesFrom) }
        : null,
    appliedAt: row.appliedAt && fromDbInstant(row.appliedAt),
    appliedFrom: row.appliedFrom && fromDbMonth(row.appliedFrom),
    status: row.status,
    proposedBy: row.proposedBy,
    proposerUnit: UnitNumber.of(row.proposerUnit),
    createdAt: fromDbInstant(row.createdAt),
    publishedAt: row.publishedAt && fromDbInstant(row.publishedAt),
    closesOn: row.closesOn && fromDbDate(row.closesOn),
    majority: row.majority,
    decidedAt: row.decidedAt && fromDbInstant(row.decidedAt),
    decidedOn: row.decidedOn && fromDbDate(row.decidedOn),
    votes: row.votes.map((vote) => ({
      unit: UnitNumber.of(vote.unit),
      userId: vote.userId,
      inFavor: vote.inFavor,
      votedAt: fromDbInstant(vote.votedAt),
    })),
  });
}
