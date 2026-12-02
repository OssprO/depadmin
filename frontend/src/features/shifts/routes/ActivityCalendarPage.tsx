import type { ActivityCalendar, ActivityEvent, ActivityEventKind } from '@depadmin/shared';
import {
  BroomIcon,
  CaretLeftIcon,
  CaretRightIcon,
  FlagIcon,
  HandshakeIcon,
  LockKeyIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { addMonths, dayOfWeek, formatLocalDate, formatMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { activityCalendarQueryOptions } from '../api';
import { describeEvent } from '../labels';

const WEEKDAYS = [
  ['L', 'lunes'],
  ['M', 'martes'],
  ['M', 'miércoles'],
  ['J', 'jueves'],
  ['V', 'viernes'],
  ['S', 'sábado'],
  ['D', 'domingo'],
] as const;

/** Each kind of event: its mark in the grid and its name in the legend. */
const KINDS: Record<ActivityEventKind, { icon: ReactNode; label: string }> = {
  SHIFT_START: { icon: <FlagIcon />, label: 'Empieza un turno' },
  HANDOVER: { icon: <HandshakeIcon />, label: 'Días de entrega' },
  CLOSE_DEADLINE: { icon: <LockKeyIcon />, label: 'Último día para cerrar' },
  GARBAGE: { icon: <TrashIcon />, label: 'Pago de basura' },
  CLEANING: { icon: <BroomIcon />, label: 'Limpieza' },
};

/** A garbage week still to confirm, or a month left to close, needs someone's attention. */
const needsAttention = (event: ActivityEvent) =>
  (event.kind === 'GARBAGE' && event.status === 'PENDING') ||
  (event.kind === 'CLOSE_DEADLINE' && event.months.some(({ closed }) => !closed));

/** The month as weeks of seven days, Monday first; null where the month has no day. */
function weeksOf(days: ActivityCalendar['days']) {
  const cells: (ActivityCalendar['days'][number] | null)[] = [
    ...Array.from({ length: dayOfWeek(days[0]!.date) - 1 }, () => null),
    ...days,
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

function Grid({ calendar }: { calendar: ActivityCalendar }) {
  return (
    <table className="w-full table-fixed border-collapse text-center">
      <caption className="sr-only">{formatMonth(calendar.month)}</caption>
      <thead>
        <tr>
          {WEEKDAYS.map(([short, long]) => (
            <th key={long} scope="col" className="pb-1 text-xs font-medium text-muted-foreground">
              <abbr title={long} className="no-underline">
                {short}
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksOf(calendar.days).map((week, index) => (
          <tr key={index}>
            {week.map((day, column) => {
              if (!day) return <td key={column} />;
              const kinds = [...new Set(day.events.map((event) => event.kind))];
              const isToday = day.date === calendar.today;
              return (
                <td
                  key={day.date}
                  aria-current={isToday ? 'date' : undefined}
                  className={cn(
                    'h-14 border border-border align-top',
                    isToday && 'outline-2 -outline-offset-2 outline-primary',
                  )}
                >
                  <div className="flex h-full flex-col items-center gap-0.5 p-0.5">
                    <span className={cn('text-xs tabular-nums', isToday && 'font-bold')}>
                      {Number(day.date.slice(8))}
                    </span>
                    <span
                      aria-hidden
                      className="flex flex-wrap justify-center gap-0.5 text-sm leading-none [&_svg]:size-3.5"
                    >
                      {kinds.map((kind) => (
                        <span
                          key={kind}
                          className={cn(
                            day.events.some((e) => e.kind === kind && needsAttention(e)) &&
                              'text-destructive',
                          )}
                        >
                          {KINDS[kind].icon}
                        </span>
                      ))}
                    </span>
                    {kinds.length > 0 && (
                      <span className="sr-only">
                        {kinds.map((kind) => KINDS[kind].label).join(', ')}
                      </span>
                    )}
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Legend() {
  return (
    <ul aria-label="Marcas del calendario" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {Object.entries(KINDS).map(([kind, { icon, label }]) => (
        <li key={kind} className="flex items-center gap-1 [&_svg]:size-3.5">
          <span aria-hidden>{icon}</span>
          {label}
        </li>
      ))}
      <li className="text-muted-foreground">En rojo: pendiente.</li>
    </ul>
  );
}

/** The days with something on, in words: what the grid's marks stand for. */
function DayList({ calendar }: { calendar: ActivityCalendar }) {
  const busy = calendar.days.filter((day) => day.events.length > 0);
  if (busy.length === 0) {
    return <p className="text-xs/relaxed text-muted-foreground">Nada registrado este mes.</p>;
  }
  return (
    <ol className="flex flex-col gap-3">
      {busy.map((day) => (
        <li key={day.date} className="flex flex-col gap-1">
          <h3 className="font-medium first-letter:uppercase">
            {formatLocalDate(day.date)}
            {day.date === calendar.today && (
              <span className="font-normal text-muted-foreground"> · hoy</span>
            )}
          </h3>
          <ul className="flex flex-col gap-1">
            {day.events.map((event, index) => (
              <li key={index} className="flex items-start gap-2 [&_svg]:mt-0.5 [&_svg]:size-3.5">
                <span aria-hidden className={cn(needsAttention(event) && 'text-destructive')}>
                  {KINDS[event.kind].icon}
                </span>
                <span>{describeEvent(event)}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

interface ActivityCalendarPageProps {
  /** "YYYY-MM". */
  readonly month: string;
  readonly thisMonth: string;
  readonly onMonthChange: (month: string) => void;
}

/**
 * What happens in the building each day of a month (phase 29): shifts and handovers, the
 * last day to close each month, garbage and cleaning. Everyone reads it, readers included,
 * and it has no actions; what the app does not know (the truck's and the cleaner's days) it
 * does not show.
 */
export function ActivityCalendarPage({
  month,
  thisMonth,
  onMonthChange,
}: ActivityCalendarPageProps) {
  const calendar = useQuery(activityCalendarQueryOptions(month));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-lg font-bold">Calendario de actividades</h1>
        <p className="text-xs/relaxed text-muted-foreground">
          Turnos, entregas, cierres, basura y limpieza, día por día. Lo que la app no sabe (qué días
          pasa la recolección o viene la limpieza) no aparece.
        </p>
      </div>
      <nav aria-label="Mes" className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Mes anterior"
          onClick={() => onMonthChange(addMonths(month, -1))}
        >
          <CaretLeftIcon />
        </Button>
        <div className="flex flex-col items-center">
          <h2 className="font-heading font-bold first-letter:uppercase">{formatMonth(month)}</h2>
          {month !== thisMonth && (
            <Button variant="link" size="sm" onClick={() => onMonthChange(thisMonth)}>
              Ir al mes actual
            </Button>
          )}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Mes siguiente"
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <CaretRightIcon />
        </Button>
      </nav>
      {calendar.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs/relaxed text-muted-foreground">No se pudo cargar el calendario.</p>
          <Button variant="outline" size="sm" onClick={() => void calendar.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {calendar.isPending && <p className="text-xs/relaxed text-muted-foreground">Cargando…</p>}
      {calendar.data && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-3">
            <Grid calendar={calendar.data} />
            <Legend />
          </div>
          <Card size="sm" role="region" aria-label="Día por día">
            <CardHeader>
              <CardTitle>
                <h2>Día por día</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DayList calendar={calendar.data} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
