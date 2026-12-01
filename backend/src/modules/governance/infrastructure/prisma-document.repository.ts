import { Injectable } from '@nestjs/common';
import {
  fromDbDate,
  fromDbInstant,
  toDbDate,
  toDbInstant,
} from '../../../platform/prisma/db-values.js';
import type { DocumentVersion as VersionRow } from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import {
  type DocumentKind,
  type DocumentRepository,
  type DocumentVersion,
  GoverningDocument,
} from '../domain/index.js';

@Injectable()
export class PrismaDocumentRepository implements DocumentRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async load(kind: DocumentKind): Promise<GoverningDocument> {
    const rows = await this.database.db.documentVersion.findMany({
      where: { document: kind },
      orderBy: { number: 'asc' },
    });
    return GoverningDocument.of(kind, rows.map(toDomain));
  }

  async saveInitial(version: DocumentVersion): Promise<void> {
    const data = {
      text: version.text,
      effectiveFrom: toDbDate(version.effectiveFrom),
      reason: version.reason,
      origin: version.origin,
      recordedAt: toDbInstant(version.recordedAt),
      recordedBy: version.recordedBy,
    };
    await this.database.db.documentVersion.upsert({
      where: { document_number: { document: version.kind, number: 1 } },
      create: { document: version.kind, number: 1, ...data },
      update: data,
    });
  }
}

function toDomain(row: VersionRow): DocumentVersion {
  return {
    kind: row.document,
    number: row.number,
    origin: row.origin,
    text: row.text,
    effectiveFrom: fromDbDate(row.effectiveFrom),
    reason: row.reason,
    recordedAt: fromDbInstant(row.recordedAt),
    recordedBy: row.recordedBy,
  };
}
