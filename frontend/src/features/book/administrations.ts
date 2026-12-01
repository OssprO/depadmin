import type { ShiftMonth } from '@depadmin/shared';

/** The months in a row one depto administered, within the opened months of the books. */
export interface Administration {
  readonly unit: number;
  readonly from: string;
  readonly to: string;
  /** It reaches the current month: still under way. */
  readonly ongoing: boolean;
}

/**
 * Who administered a month: the delegate when there is a delegation (not the depto that
 * handed it over), otherwise the scheduled depto while it answers for it. Nobody when an
 * inactive depto has no cover.
 */
function administratorOf(month: ShiftMonth): number | null {
  if (month.delegation) return month.delegation.delegateUnit;
  return month.responsibleUnits.includes(month.scheduledUnit) ? month.scheduledUnit : null;
}

/**
 * The building's administrations, newest first: each run of months in a row that one depto
 * answered for, its delegations included, so 501 covering 502's shift right after its own
 * reads as one administration. Only opened months count: the balance needs them.
 */
export function administrationsOf(
  calendar: readonly ShiftMonth[],
  opened: ReadonlySet<string>,
  currentMonth: string,
): Administration[] {
  const runs: { unit: number; months: string[] }[] = [];
  for (const month of [...calendar].sort((a, b) => a.month.localeCompare(b.month))) {
    const unit = opened.has(month.month) ? administratorOf(month) : null;
    const last = runs.at(-1);
    if (unit === null) {
      // A gap (nobody, or a month not opened) ends the run before it.
      runs.push({ unit: -1, months: [] });
    } else if (last?.unit === unit) {
      last.months.push(month.month);
    } else {
      runs.push({ unit, months: [month.month] });
    }
  }
  return runs
    .filter((run) => run.months.length > 0)
    .map((run) => {
      const from = run.months[0] ?? '';
      const to = run.months.at(-1) ?? '';
      return { unit: run.unit, from, to, ongoing: to >= currentMonth };
    })
    .reverse();
}
