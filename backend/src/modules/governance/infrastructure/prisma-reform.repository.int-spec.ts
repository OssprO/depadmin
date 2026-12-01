import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../../../test/support/database.js';
import { type Actor, Instant, LocalDate, UnitNumber } from '../../../shared-kernel/index.js';
import { DEFAULT_VOTING_RULES, Reform } from '../domain/index.js';
import { PrismaReformRepository } from './prisma-reform.repository.js';

const ctx = useTestDatabase();
const repository = () => new PrismaReformRepository(ctx.database);
const now = Instant.ofEpochMillis(Date.parse('2026-12-02T18:00:00.000Z'));
const today = LocalDate.parse('2026-12-02');

/** 401's owner, written straight: identity is another module. */
async function givenOwner401(): Promise<Actor> {
  const id = crypto.randomUUID();
  await ctx.database.client.user.create({
    data: { id, username: '401', role: 'OWNER', unitNumber: 401 },
  });
  return { role: 'OWNER', userId: id, unit: UnitNumber.of(401) };
}

describe('PrismaReformRepository', () => {
  it('round-trips a reform and its votes, and finds the votes past their last day', async () => {
    const proposer = await givenOwner401();
    const reform = Reform.propose(
      crypto.randomUUID(),
      'HOUSE_RULES',
      1,
      { title: 'Ruido', reason: 'Motivo', text: '## Ruido\n- Hasta la 1:00.' },
      { userId: proposer.userId, unit: UnitNumber.of(401) },
      now,
    );
    await repository().add(reform);
    reform.publish(proposer, DEFAULT_VOTING_RULES, today, now);
    await repository().save(reform);
    const { vote } = reform.vote(proposer, true, UnitNumber.all(), today, now);
    await repository().addVote(reform.id, vote);

    expect(await repository().findById(reform.id)).toEqual(reform);
    expect(await repository().closedBefore(LocalDate.parse('2026-12-17'))).toEqual([]);
    expect(
      (await repository().closedBefore(LocalDate.parse('2026-12-18'))).map((r) => r.id),
    ).toEqual([reform.id]);
    expect(await repository().awaiting(UnitNumber.of(401), today)).toEqual([]);
    expect((await repository().awaiting(UnitNumber.of(501), today)).map((r) => r.id)).toEqual([
      reform.id,
    ]);

    await repository().clearVotes(reform.id);
    expect((await repository().findById(reform.id))?.votes).toEqual([]);
  });

  it('refuses in the database a draft with a vote date, or a decided reform without its day', async () => {
    const proposer = await givenOwner401();
    const insert = (status: string, published: boolean, decided: boolean) =>
      ctx.database.client.$executeRawUnsafe(
        `INSERT INTO reform (id, document, base_version, title, reason, text, status, proposed_by, proposer_unit, created_at, published_at, closes_on, majority, decided_at)
         VALUES (gen_random_uuid(), 'HOUSE_RULES', 1, 'T', 'R', 'X', $1::reform_status, $2::uuid, 401, now(),
                 ${published ? "now(), '2026-12-17', 6" : 'NULL, NULL, NULL'}, ${decided ? 'now()' : 'NULL'})`,
        status,
        proposer.userId,
      );
    await expect(insert('DRAFT', true, false)).rejects.toThrow(/reform_draft/);
    await expect(insert('VOTING', false, false)).rejects.toThrow(/reform_published/);
    await expect(insert('APPROVED', true, false)).rejects.toThrow(/reform_decided/);
    await expect(insert('VOTING', true, true)).rejects.toThrow(/reform_decided/);
    await insert('VOTING', true, false);
  });
});
