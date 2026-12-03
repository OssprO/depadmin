import { Injectable } from '@nestjs/common';
import { fromDbInstant, toDbInstant } from '../../../platform/prisma/db-values.js';
import type {
  LegalAcceptance as AcceptanceRow,
  LegalDocumentVersion as VersionRow,
} from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import type {
  Acceptance,
  AcceptedVersions,
  LegalDocument,
  LegalRepository,
  LegalVersion,
} from '../domain/index.js';

@Injectable()
export class PrismaLegalRepository implements LegalRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async current(): Promise<LegalVersion[]> {
    // The latest of each document: a handful of rows, one query.
    const rows = await this.database.db.legalDocumentVersion.findMany({
      distinct: ['document'],
      orderBy: [{ document: 'asc' }, { number: 'desc' }],
    });
    return rows.map(toVersion);
  }

  async versions(document: LegalDocument): Promise<LegalVersion[]> {
    const rows = await this.database.db.legalDocumentVersion.findMany({
      where: { document },
      orderBy: { number: 'asc' },
    });
    return rows.map(toVersion);
  }

  async version(document: LegalDocument, number: number): Promise<LegalVersion | null> {
    const row = await this.database.db.legalDocumentVersion.findUnique({
      where: { document_number: { document, number } },
    });
    return row && toVersion(row);
  }

  async add(version: LegalVersion): Promise<void> {
    await this.database.db.legalDocumentVersion.create({
      data: {
        document: version.document,
        number: version.number,
        text: version.text,
        summary: version.summary,
        publishedAt: toDbInstant(version.publishedAt),
        publishedBy: version.publishedBy,
      },
    });
  }

  async lock(): Promise<void> {
    await this.database.db
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtext('legal_document_version'))`;
  }

  async acceptedBy(userId: string): Promise<AcceptedVersions> {
    const rows = await this.database.db.legalAcceptance.groupBy({
      by: ['document'],
      where: { userId },
      _max: { version: true },
    });
    return new Map(rows.map((row) => [row.document, row._max.version ?? 0]));
  }

  async accept(acceptances: readonly Acceptance[]): Promise<void> {
    if (acceptances.length === 0) return;
    // Accepting twice at once (two taps) records it once.
    await this.database.db.legalAcceptance.createMany({
      data: acceptances.map((acceptance) => ({
        userId: acceptance.userId,
        document: acceptance.document,
        version: acceptance.version,
        acceptedAt: toDbInstant(acceptance.acceptedAt),
      })),
      skipDuplicates: true,
    });
  }

  async latestAcceptances(): Promise<Acceptance[]> {
    const rows = await this.database.db.legalAcceptance.findMany({
      distinct: ['userId', 'document'],
      orderBy: [{ userId: 'asc' }, { document: 'asc' }, { version: 'desc' }],
    });
    return rows.map(toAcceptance);
  }
}

function toVersion(row: VersionRow): LegalVersion {
  return {
    document: row.document,
    number: row.number,
    text: row.text,
    summary: row.summary,
    publishedAt: fromDbInstant(row.publishedAt),
    publishedBy: row.publishedBy,
  };
}

function toAcceptance(row: AcceptanceRow): Acceptance {
  return {
    userId: row.userId,
    document: row.document,
    version: row.version,
    acceptedAt: fromDbInstant(row.acceptedAt),
  };
}
