import { type CurrentUser, MAX_CALENDAR_MONTHS, type ShiftMonth } from '@depadmin/shared';
import { Link } from '@tanstack/react-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FileActions } from '@/components/FileActions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { addMonths, formatMonthRange } from '@/lib/format';
import { useCurrentUser } from '@/lib/use-session';
import { currentShiftQueryOptions, fetchSchedulePdf, shiftCalendarQueryOptions } from '../api';
import { CoverSection } from '../components/CoverSection';
import { PeriodCard } from '../components/PeriodCard';
import { formatShiftMonths } from '../labels';

/** A whole cycle: ten deptos, two months each. Earlier shifts come a cycle at a time. */
export const CYCLE_MONTHS = 20;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function byPeriod(months: readonly ShiftMonth[]): ShiftMonth[][] {
  const periods: ShiftMonth[][] = [];
  for (const month of months) {
    const last = periods.at(-1);
    if (last?.[0]?.period.start === month.period.start) last.push(month);
    else periods.push([month]);
  }
  return periods;
}

/**
 * The cycles before the current period's, newest first, each at most a cycle long so the
 * API always answers, and none before the rotation starts.
 */
function earlierRanges(start: string, rotationStart: string, cycles: number) {
  const ranges: { from: string; to: string }[] = [];
  for (let cycle = 1; cycle <= cycles; cycle++) {
    const to = addMonths(start, -(cycle - 1) * CYCLE_MONTHS - 1);
    if (to < rotationStart) break;
    const from = addMonths(start, -cycle * CYCLE_MONTHS);
    ranges.push({ from: from < rotationStart ? rotationStart : from, to });
  }
  return ranges;
}

/**
 * "Tu próximo turno", for an owner: their depto's period in the cycle from the current one,
 * which holds each depto once.
 */
function NextShift({ user, cycle }: { user: CurrentUser; cycle: readonly ShiftMonth[] }) {
  if (user.role !== 'OWNER' || user.unit === null) return null;
  const mine = cycle.find((month) => month.scheduledUnit === user.unit);
  if (!mine) return null;
  const { start, end } = mine.period;
  const isCurrent = start === cycle[0]?.period.start;
  return (
    <Alert>
      <AlertDescription>
        {isCurrent ? (
          <>
            <span className="font-medium">Tu turno es el actual</span>:{' '}
            {formatShiftMonths(start, end)}. El siguiente:{' '}
            {formatShiftMonths(addMonths(start, CYCLE_MONTHS), addMonths(end, CYCLE_MONTHS))}.
          </>
        ) : (
          <>
            <span className="font-medium">Tu próximo turno</span>: {formatShiftMonths(start, end)}.
          </>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** The schedule of a range as a PDF, to share: a cycle from the current shift by default. */
function SchedulePdf({ start }: { start: string }) {
  const [range, setRange] = useState({ from: start, to: addMonths(start, CYCLE_MONTHS - 1) });
  const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
  const valid =
    MONTH.test(range.from) &&
    MONTH.test(range.to) &&
    range.from <= range.to &&
    index(range.to) - index(range.from) < MAX_CALENDAR_MONTHS;
  return (
    <Card size="sm" role="region" aria-label="Compartir el calendario de turnos">
      <CardHeader>
        <CardTitle>
          <h2>Compartir el calendario de turnos</h2>
        </CardTitle>
        <CardDescription>
          Un PDF con los turnos, sus delegaciones y multas, y el último día para cerrar cada mes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {(['from', 'to'] as const).map((name) => (
            <Field key={name}>
              <FieldLabel htmlFor={`schedule-${name}`}>
                {name === 'from' ? 'Desde' : 'Hasta'}
              </FieldLabel>
              <Input
                id={`schedule-${name}`}
                type="month"
                value={range[name]}
                onChange={(event) => setRange({ ...range, [name]: event.target.value })}
              />
            </Field>
          ))}
        </div>
        {valid ? (
          <FileActions
            fetchFile={() => fetchSchedulePdf(range.from, range.to)}
            title={`Turnos ${formatMonthRange(range.from, range.to)}`}
          />
        ) : (
          <p role="status" className="text-xs/relaxed text-muted-foreground">
            Elige de 1 a {MAX_CALENDAR_MONTHS} meses.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function ShiftsPage() {
  const user = useCurrentUser();
  const current = useQuery(currentShiftQueryOptions);
  const [cyclesBack, setCyclesBack] = useState(0);
  const start = current.data?.current.period.start;
  const rotationStart = current.data?.rotationStart;
  const ahead = useQuery({
    ...shiftCalendarQueryOptions(start ?? '', addMonths(start ?? '2000-01', CYCLE_MONTHS - 1)),
    enabled: start !== undefined,
  });
  const ranges =
    start && rotationStart ? earlierRanges(start, rotationStart, cyclesBack).reverse() : [];
  const earlier = useQueries({
    queries: ranges.map(({ from, to }) => shiftCalendarQueryOptions(from, to)),
  });
  const failed = current.isError || ahead.isError || earlier.some((query) => query.isError);
  const loaded = ahead.data !== undefined && earlier.every((query) => query.data !== undefined);
  const shown = ranges[0]?.from ?? start;
  const hasEarlier = shown !== undefined && rotationStart !== undefined && shown > rotationStart;
  const months = loaded
    ? [...earlier.flatMap((query) => query.data ?? []), ...(ahead.data ?? [])]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-lg font-bold">Turnos</h1>
        <p className="text-xs/relaxed text-muted-foreground">
          Cada depto administra dos meses, en orden: 501, 502, 401, 402, 301, 302, 201, 202, 101 y
          102. El ciclo completo dura 20 meses.
        </p>
      </div>
      {ahead.data && <NextShift user={user} cycle={ahead.data} />}
      <CoverSection />
      <Button variant="outline" className="self-start" render={<Link to="/shifts/calendar" />}>
        Calendario de actividades
      </Button>
      {failed && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs/relaxed text-muted-foreground">No se pudo cargar el calendario.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void Promise.all([
                current.refetch(),
                ahead.refetch(),
                ...earlier.map((query) => query.refetch()),
              ])
            }
          >
            Reintentar
          </Button>
        </div>
      )}
      {!failed && !loaded && <p className="text-xs/relaxed text-muted-foreground">Cargando…</p>}
      {loaded && (
        <>
          {hasEarlier && (
            <Button variant="outline" onClick={() => setCyclesBack((back) => back + 1)}>
              Ver turnos anteriores
            </Button>
          )}
          <ol aria-label="Ciclo de turnos" className="flex flex-col gap-4">
            {byPeriod(months).map((period) => (
              <li key={period[0]!.period.start}>
                <PeriodCard
                  months={period}
                  user={user}
                  isCurrent={period[0]!.period.start === start}
                />
              </li>
            ))}
          </ol>
          {start && <SchedulePdf start={start} />}
        </>
      )}
    </div>
  );
}
