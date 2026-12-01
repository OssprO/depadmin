import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../../../test/support/database.js';
import {
  type Actor,
  Instant,
  LocalDate,
  UnitNumber,
  YearMonth,
} from '../../../shared-kernel/index.js';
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

  it('round-trips a parameter change, approved and applied, and lists it to apply until then', async () => {
    const proposer = await givenOwner401();
    const reform = Reform.proposeChange(
      crypto.randomUUID(),
      { title: 'Cuota a $750', reason: 'Subió la luz.' },
      { parameter: 'maintenanceFee', value: 75_000, appliesFrom: YearMonth.parse('2027-01') },
      { userId: proposer.userId, unit: UnitNumber.of(401) },
      today,
      now,
    );
    await repository().add(reform);
    reform.publish(proposer, DEFAULT_VOTING_RULES, today, now);
    reform.approve(today, now);
    await repository().save(reform);

    expect(await repository().findById(reform.id)).toEqual(reform);
    expect((await repository().toApply()).map((r) => r.id)).toEqual([reform.id]);
    expect((await repository().parameterReforms()).map((r) => r.id)).toEqual([reform.id]);

    reform.apply(YearMonth.parse('2027-02'), now);
    await repository().save(reform);
    expect(await repository().findById(reform.id)).toEqual(reform);
    expect(await repository().toApply()).toEqual([]);
  });

  it('keeps a document’s reform and a parameter’s apart in the database', async () => {
    const proposer = await givenOwner401();
    const insert = (columns: string) =>
      ctx.database.client.$executeRawUnsafe(
        `INSERT INTO reform (id, target, document, base_version, text, parameter, value, applies_from, title, reason, status, proposed_by, proposer_unit, created_at)
         VALUES (gen_random_uuid(), ${columns}, 'T', 'R', 'DRAFT', $1::uuid, 401, now())`,
        proposer.userId,
      );
    await expect(insert(`'PARAMETER', NULL, NULL, NULL, 'votingDays', 20, NULL`)).rejects.toThrow(
      /reform_target_parameter/,
    );
    await expect(
      insert(`'PARAMETER', 'HOUSE_RULES', NULL, NULL, 'votingDays', 20, '2027-01-01'`),
    ).rejects.toThrow(/reform_target_parameter/);
    await expect(
      insert(`'DOCUMENT', 'HOUSE_RULES', 1, 'X', 'votingDays', NULL, NULL`),
    ).rejects.toThrow(/reform_target_document/);
    await expect(
      insert(`'PARAMETER', NULL, NULL, NULL, 'water', 20, '2027-01-01'`),
    ).rejects.toThrow(/reform_parameter/);
    await expect(
      insert(`'PARAMETER', NULL, NULL, NULL, 'votingDays', 20, '2027-01-15'`),
    ).rejects.toThrow(/reform_applies_from/);
    await insert(`'PARAMETER', NULL, NULL, NULL, 'votingDays', 20, '2027-01-01'`);
  });
});
