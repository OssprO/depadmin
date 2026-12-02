import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { useTestDatabase } from '../../../../test/support/database.js';
import { LocalDate } from '../../../shared-kernel/index.js';
import { PaletteSchedule } from '../domain/index.js';
import { PrismaPaletteScheduleRepository } from './prisma-palette-schedule.repository.js';

const ctx = useTestDatabase();
const repository = () => new PrismaPaletteScheduleRepository(ctx.database);
const d = (text: string) => LocalDate.parse(text);
const schedule = (palette: string, from: string, to: string) =>
  PaletteSchedule.restore({ id: crypto.randomUUID(), palette, from: d(from), to: d(to) });

describe('PrismaPaletteScheduleRepository', () => {
  it('round-trips schedules and finds them by the days they cover', async () => {
    const december = schedule('navidad', '2026-12-01', '2026-12-31');
    const spring = schedule('primavera', '2027-03-20', '2027-04-30');
    await repository().add(spring);
    await repository().add(december);

    expect(await repository().findById(december.id)).toEqual(december);
    expect(await repository().findOverlapping(d('2026-12-31'), d('2026-12-31'))).toEqual([
      december,
    ]);
    expect(await repository().findOverlapping(d('2027-01-01'), d('2027-03-19'))).toEqual([]);
    expect(await repository().findEndingOnOrAfter(d('2026-12-31'))).toEqual([december, spring]);
    expect(await repository().findEndingOnOrAfter(d('2027-01-01'))).toEqual([spring]);

    await repository().remove(december.id);
    expect(await repository().findById(december.id)).toBeNull();
  });

  it('keeps one palette a day even when two requests pass the check at once', async () => {
    await repository().add(schedule('navidad', '2026-12-01', '2026-12-31'));

    // The constraint, not the domain: the second one never reached `assertNoOverlap`.
    await expect(
      repository().add(schedule('primavera', '2026-12-31', '2027-01-06')),
    ).rejects.toThrow(withCode('PALETTES_OVERLAP'));
    await repository().add(schedule('primavera', '2027-01-01', '2027-01-06'));
  });

  it('refuses a reversed period in the database too', async () => {
    await expect(
      ctx.database.client.$executeRaw`
        INSERT INTO palette_schedule (id, palette, starts_on, ends_on)
        VALUES (gen_random_uuid(), 'navidad', '2026-12-31', '2026-12-01')`,
    ).rejects.toThrow(/palette_schedule_in_order/);
  });
});
