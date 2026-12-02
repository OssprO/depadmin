import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, LocalDate } from '../../../shared-kernel/index.js';
import { admin, owner } from '../../shifts/application/testing.js';
import { assertUsablePalette } from './palettes.js';
import { appearanceFixture } from './testing.js';

const d = (text: string) => LocalDate.parse(text);
const december = { palette: 'navidad', from: d('2026-12-01'), to: d('2026-12-31') };
const reader: Actor = { role: 'READER', userId: 'u-reader', unit: null };

describe('palettes by date', () => {
  it('lets the superadmin schedule a palette, audited, and shows it on its days', async () => {
    const fx = appearanceFixture('2026-11-20');

    const scheduled = await fx.schedule.execute(admin, december);

    expect(fx.audit.actions).toEqual(['PALETTE_SCHEDULED']);
    expect(fx.audit.entries[0]?.change).toMatchObject({
      entity: 'palette_schedule',
      entityId: scheduled.id,
      entityLabel: 'Navidad',
    });
    expect(await fx.current.execute()).toBeNull();
    fx.clock.advanceDays(11); // 1 December
    expect((await fx.current.execute())?.palette).toBe('navidad');
  });

  it('leaves it to the superadmin: it is how the app looks, not a decision of the building', async () => {
    const fx = appearanceFixture('2026-11-20');
    await expect(fx.schedule.execute(owner(401), december)).rejects.toThrow(
      withCode('SUPERADMIN_ONLY'),
    );
    await expect(fx.schedule.execute(reader, december)).rejects.toThrow(
      withCode('SUPERADMIN_ONLY'),
    );
    const { id } = await fx.schedule.execute(admin, december);
    await expect(fx.remove.execute(owner(401), id)).rejects.toThrow(withCode('SUPERADMIN_ONLY'));
  });

  it('refuses a palette not in the catalog, an overlap and a period already over', async () => {
    const fx = appearanceFixture('2026-11-20');
    await fx.schedule.execute(admin, december);

    await expect(fx.schedule.execute(admin, { ...december, palette: 'neón' })).rejects.toThrow(
      withCode('PALETTE_UNKNOWN'),
    );
    await expect(
      fx.schedule.execute(admin, {
        palette: 'primavera',
        from: d('2026-12-31'),
        to: d('2027-01-06'),
      }),
    ).rejects.toThrow(withCode('PALETTES_OVERLAP'));
    await expect(
      fx.schedule.execute(admin, {
        palette: 'muertos',
        from: d('2026-10-28'),
        to: d('2026-11-02'),
      }),
    ).rejects.toThrow(withCode('PALETTE_PERIOD_OVER'));
    expect(fx.schedules.rows.size).toBe(1);
  });

  it('refuses a palette that does not pass WCAG AA', () => {
    const faint = {
      name: 'Pálida',
      light: { primary: '#f0f0f0', primaryForeground: '#ffffff' },
      dark: { primary: '#fda4af', primaryForeground: '#4c0519' },
    };
    expect(() => assertUsablePalette('palida', faint)).toThrow(
      withCode('PALETTE_CONTRAST_TOO_LOW'),
    );
    expect(() => assertUsablePalette('nada', undefined)).toThrow(withCode('PALETTE_UNKNOWN'));
  });

  it('lists today’s and the coming schedules, and removes one, audited', async () => {
    const fx = appearanceFixture('2026-11-20');
    const spring = await fx.schedule.execute(admin, {
      palette: 'primavera',
      from: d('2027-03-20'),
      to: d('2027-04-30'),
    });
    const { id } = await fx.schedule.execute(admin, december);
    await fx.schedule.execute(admin, {
      palette: 'muertos',
      from: d('2026-11-01'),
      to: d('2026-11-20'),
    });

    expect((await fx.list.execute()).map((s) => s.palette)).toEqual([
      'muertos',
      'navidad',
      'primavera',
    ]);
    await fx.remove.execute(admin, id);
    expect((await fx.list.execute()).map((s) => s.id)).not.toContain(id);
    expect(fx.audit.actions.at(-1)).toBe('PALETTE_SCHEDULE_REMOVED');
    await expect(fx.remove.execute(admin, id)).rejects.toThrow(
      withCode('PALETTE_SCHEDULE_NOT_FOUND'),
    );
    fx.clock.advanceDays(1); // 21 November: the Día de muertos one is over.
    expect((await fx.list.execute()).map((s) => s.id)).toEqual([spring.id]);
  });
});
