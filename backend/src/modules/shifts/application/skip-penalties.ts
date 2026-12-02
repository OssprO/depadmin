import type { Money } from '../../../shared-kernel/index.js';
import type { GetShiftSkipPenalties } from '../../billing/application/index.js';
import type { ShiftAssignment } from '../domain/index.js';

/**
 * The skip penalty charged to the scheduled depto for each skipped month among the
 * assignments, by month (`2026-10`). Only skipped shifts are asked about: the others have
 * none.
 */
export async function skipPenaltiesOf(
  penalties: GetShiftSkipPenalties,
  assignments: readonly ShiftAssignment[],
): Promise<Map<string, Money>> {
  const skipped = assignments.filter(({ delegation }) => delegation?.reason === 'SKIPPED_SHIFT');
  if (skipped.length === 0) return new Map();
  const charges = await penalties.of(skipped.map(({ month }) => month));
  return new Map(
    charges
      .filter((charge) =>
        skipped.some(
          ({ month, scheduledUnit }) => month.equals(charge.month) && scheduledUnit === charge.unit,
        ),
      )
      .map((charge) => [String(charge.month), charge.amount]),
  );
}
