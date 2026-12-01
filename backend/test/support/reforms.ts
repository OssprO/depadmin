import { randomUUID } from 'node:crypto';
import type { PrismaDatabase } from '../../src/platform/prisma/prisma-database.js';

/**
 * A parameter change the owners already approved by vote, written straight (the vote itself
 * is covered by reforms.int-spec): for specs about applying it. Proposed by `unit`'s owner.
 */
export async function givenApprovedChange(
  database: PrismaDatabase,
  change: { parameter: string; value: number; appliesFrom: string; unit: number },
): Promise<string> {
  const proposer = await database.client.user.findFirstOrThrow({
    where: { username: String(change.unit) },
  });
  const id = randomUUID();
  await database.client.reform.create({
    data: {
      id,
      target: 'PARAMETER',
      title: `Cambio de ${change.parameter}`,
      reason: 'Aprobado en la app',
      parameter: change.parameter,
      value: change.value,
      appliesFrom: new Date(`${change.appliesFrom}-01T00:00:00Z`),
      status: 'APPROVED',
      proposedBy: proposer.id,
      proposerUnit: change.unit,
      createdAt: new Date('2026-10-20T18:00:00Z'),
      publishedAt: new Date('2026-10-20T18:00:00Z'),
      closesOn: new Date('2026-11-04T00:00:00Z'),
      majority: 6,
      decidedAt: new Date('2026-10-30T18:00:00Z'),
      decidedOn: new Date('2026-10-30T00:00:00Z'),
    },
  });
  return id;
}
