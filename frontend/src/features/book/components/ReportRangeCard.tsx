import { MAX_REPORT_RANGE_MONTHS, type MonthHistory } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { FileActions } from '@/components/FileActions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { shiftCalendarQueryOptions } from '@/features/shifts/api';
import { addMonths, buildingToday, formatMonth, formatMonthRange } from '@/lib/format';
import { type Administration, administrationsOf } from '../administrations';
import { fetchReportRangePdf } from '../api';

interface Range {
  readonly from: string;
  readonly to: string;
}

/** The calendar answers up to 36 months; the administrations of the last three years are plenty. */
const CALENDAR_MONTHS = 36;
/** Shortcuts shown: the latest administrations. */
const SHORTCUTS = 4;

const MONTH = /^(\d{4})-(\d{2})$/;

/** How many months the range covers, both ends included; 0 when it is backwards or unfinished. */
function monthCount({ from, to }: Range): number {
  const start = MONTH.exec(from);
  const end = MONTH.exec(to);
  if (!start || !end) return 0;
  const index = (match: RegExpExecArray) => Number(match[1]) * 12 + Number(match[2]);
  return Math.max(0, index(end) - index(start) + 1);
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const list = new Intl.ListFormat('es', { type: 'conjunction' });

/**
 * The administrations since the cut-over, from the shift calendar; none for the history, whose
 * shifts the platform does not know. An empty list while it loads or if it fails: the months
 * are still there to pick by hand.
 */
function useAdministrations(months: MonthHistory['months']): Administration[] {
  const live = months.filter((entry) => !entry.historical).map((entry) => entry.month);
  const newest = live[0] ?? '';
  const oldest = live.at(-1) ?? '';
  const from = [oldest, addMonths(newest, 1 - CALENDAR_MONTHS)].sort().at(-1) ?? '';
  const calendar = useQuery({
    ...shiftCalendarQueryOptions(from, newest),
    enabled: live.length > 0,
  });
  if (!calendar.data) return [];
  return administrationsOf(calendar.data, new Set(live), buildingToday().slice(0, 7));
}

/**
 * Several months' reports in one PDF, one after the other, as the building shared its balances
 * on paper: to hand over a whole administration at once. Its shortcuts pick an administration;
 * by default the latest one that has ended.
 */
export function ReportRangeCard({ months }: { months: MonthHistory['months'] }) {
  const titleId = useId();
  const administrations = useAdministrations(months);
  const [chosen, setChosen] = useState<Range | null>(null);
  const newest = months[0]?.month ?? '';
  const latest = administrations.find((run) => !run.ongoing) ?? administrations[0];
  const range: Range = chosen ?? latest ?? { from: newest, to: newest };

  const length = monthCount(range);
  const valid = length >= 1 && length <= MAX_REPORT_RANGE_MONTHS;
  const open = months
    .filter(
      (entry) => entry.status === 'OPEN' && entry.month >= range.from && entry.month <= range.to,
    )
    .map((entry) => formatMonth(entry.month))
    .reverse();

  return (
    <Card size="sm" role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>Balance de varios meses</CardTitle>
        <CardDescription>
          Los reportes de varios meses en un solo PDF, uno tras otro, como el balance en papel.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {administrations.length > 0 && (
          <div role="group" aria-label="Administraciones" className="flex flex-wrap gap-2">
            {administrations.slice(0, SHORTCUTS).map((run) => {
              const selected = run.from === range.from && run.to === range.to;
              return (
                <Button
                  key={run.from}
                  variant={selected ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={selected}
                  onClick={() => setChosen({ from: run.from, to: run.to })}
                >
                  Depto {run.unit} · {formatMonthRange(run.from, run.to)}
                  {run.ongoing && ' (en curso)'}
                </Button>
              );
            })}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {(['from', 'to'] as const).map((name) => (
            <Field key={name}>
              <FieldLabel htmlFor={`report-range-${name}`}>
                {name === 'from' ? 'Desde' : 'Hasta'}
              </FieldLabel>
              <Input
                id={`report-range-${name}`}
                type="month"
                min={months.at(-1)?.month}
                max={newest}
                value={range[name]}
                onChange={(event) => setChosen({ ...range, [name]: event.target.value })}
              />
            </Field>
          ))}
        </div>
        {valid ? (
          <FileActions
            fetchFile={() => fetchReportRangePdf(range.from, range.to)}
            title={`Balance de ${formatMonthRange(range.from, range.to)}`}
          >
            {open.length > 0 && (
              <p className="text-xs/relaxed text-muted-foreground">
                {capitalized(list.format(open))}{' '}
                {open.length === 1
                  ? 'sigue abierto: sale como borrador.'
                  : 'siguen abiertos: salen como borrador.'}
              </p>
            )}
          </FileActions>
        ) : (
          <p className="text-xs/relaxed text-muted-foreground" role="status">
            Elige de 1 a {MAX_REPORT_RANGE_MONTHS} meses, y que el último no sea anterior al
            primero.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
