import { Injectable } from '@nestjs/common';
import { translateViolations } from '../../../platform/prisma/db-errors.js';
import {
  fromDbDate,
  fromDbInstant,
  toDbDate,
  toDbInstant,
} from '../../../platform/prisma/db-values.js';
import type {
  Reform as ReformRow,
  ReformVote as VoteRow,
} from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { ConflictError, type LocalDate, UnitNumber } from '../../../shared-kernel/index.js';
import {
  type DocumentKind,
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
        document: reform.kind,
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
  };
}

function toDomain(row: ReformRow & { votes: VoteRow[] }): Reform {
  return Reform.restore({
    id: row.id,
    kind: row.document,
    baseVersion: row.baseVersion,
    title: row.title,
    reason: row.reason,
    text: row.text,
    status: row.status,
    proposedBy: row.proposedBy,
    proposerUnit: UnitNumber.of(row.proposerUnit),
    createdAt: fromDbInstant(row.createdAt),
    publishedAt: row.publishedAt && fromDbInstant(row.publishedAt),
    closesOn: row.closesOn && fromDbDate(row.closesOn),
    majority: row.majority,
    decidedAt: row.decidedAt && fromDbInstant(row.decidedAt),
    votes: row.votes.map((vote) => ({
      unit: UnitNumber.of(vote.unit),
      userId: vote.userId,
      inFavor: vote.inFavor,
      votedAt: fromDbInstant(vote.votedAt),
    })),
  });
}
