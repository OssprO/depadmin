import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../../../test/support/database.js';
import { Instant, LocalDate } from '../../../shared-kernel/index.js';
import type { DocumentVersion } from '../domain/index.js';
import { PrismaDocumentRepository } from './prisma-document.repository.js';

const ctx = useTestDatabase();
const repository = () => new PrismaDocumentRepository(ctx.database);
const now = Instant.ofEpochMillis(Date.parse('2026-12-01T18:00:00.000Z'));

/** The superadmin's account, written straight: identity is another module. */
async function givenSuperadmin(): Promise<string> {
  const id = crypto.randomUUID();
  await ctx.database.client.user.create({
    data: { id, username: 'admin', role: 'SUPERADMIN' },
  });
  return id;
}

const initial = (recordedBy: string, text: string): DocumentVersion => ({
  kind: 'HOUSE_RULES',
  number: 1,
  origin: 'INITIAL',
  text,
  effectiveFrom: LocalDate.parse('2023-01-14'),
  reason: 'Minuta de la reunión del 14 de enero de 2023',
  recordedAt: now,
  recordedBy,
  reformId: null,
});

describe('PrismaDocumentRepository', () => {
  it('keeps the initial version, replaces it on a correction, and each document apart', async () => {
    const admin = await givenSuperadmin();
    await repository().saveInitial(initial(admin, '## Ruido\n- Hasta las 22:00hrs.'));
    const corrected = initial(admin, '## Ruido\n- Lunes a jueves, hasta las 22:00hrs.');
    await repository().saveInitial(corrected);

    const rules = await repository().load('HOUSE_RULES');
    expect(rules.versions).toEqual([corrected]);
    expect((await repository().load('AGREEMENTS')).versions).toEqual([]);
  });

  it('refuses in the database what the domain refuses', async () => {
    const admin = await givenSuperadmin();
    const insert = (data: Partial<Record<string, unknown>>) =>
      ctx.database.client.$executeRawUnsafe(
        `INSERT INTO document_version (document, number, text, effective_from, reason, origin, recorded_at, recorded_by)
         VALUES ('AGREEMENTS', $1, $2, '2026-08-01', $3, 'INITIAL', now(), $4::uuid)`,
        data['number'] ?? 1,
        data['text'] ?? 'Texto',
        data['reason'] ?? 'Rol',
        admin,
      );

    await expect(insert({ number: 2 })).rejects.toThrow(/document_version_initial/);
    await expect(insert({ text: '  ' })).rejects.toThrow(/document_version_text/);
    await expect(insert({ reason: '' })).rejects.toThrow(/document_version_reason/);
  });
});
