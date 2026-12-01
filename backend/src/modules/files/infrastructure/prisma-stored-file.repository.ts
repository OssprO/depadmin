import { Injectable } from '@nestjs/common';
import { toDbInstant } from '../../../platform/prisma/db-values.js';
import type { StoredFile as StoredFileRow } from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import type { Instant, StoredFile, StoredMediaType } from '../../../shared-kernel/index.js';
import type { StoredFileRepository } from '../domain/index.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

@Injectable()
export class PrismaStoredFileRepository implements StoredFileRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async add(file: StoredFile, at: Instant): Promise<void> {
    await this.database.db.storedFile.create({
      data: { ...file, storedAt: toDbInstant(at) },
    });
  }

  async markRemoved(id: string, at: Instant): Promise<boolean> {
    const { count } = await this.database.db.storedFile.updateMany({
      where: { id, removedAt: null },
      data: { removedAt: toDbInstant(at) },
    });
    return count === 1;
  }

  async findLive(id: string): Promise<StoredFile | null> {
    if (!UUID.test(id)) return null;
    const row = await this.database.db.storedFile.findFirst({ where: { id, removedAt: null } });
    return row && toStoredFile(row);
  }

  async findLiveMany(ids: readonly string[]): Promise<StoredFile[]> {
    const rows = await this.database.db.storedFile.findMany({
      where: { id: { in: ids.filter((id) => UUID.test(id)) }, removedAt: null },
      orderBy: [{ storedAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toStoredFile);
  }

  async totalSize(): Promise<number> {
    const { _sum } = await this.database.db.storedFile.aggregate({
      where: { purgedAt: null },
      _sum: { size: true },
    });
    return _sum.size ?? 0;
  }

  async recorded(names: readonly string[]): Promise<Set<string>> {
    const ids = names.filter((name) => UUID.test(name));
    const rows = await this.database.db.storedFile.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  async removedBefore(before: Instant): Promise<string[]> {
    const rows = await this.database.db.storedFile.findMany({
      where: { removedAt: { lt: toDbInstant(before) }, purgedAt: null },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async markPurged(ids: readonly string[], at: Instant): Promise<void> {
    if (ids.length === 0) return;
    await this.database.db.storedFile.updateMany({
      where: { id: { in: [...ids] } },
      data: { purgedAt: toDbInstant(at) },
    });
  }
}

export function toStoredFile(row: StoredFileRow): StoredFile {
  return {
    id: row.id,
    name: row.name,
    mediaType: row.mediaType as StoredMediaType,
    size: row.size,
    sha256: row.sha256,
  };
}
