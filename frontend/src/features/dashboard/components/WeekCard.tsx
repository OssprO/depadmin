import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { KINDS, needsAttention } from '@/features/shifts/components/activity-kinds';
import { describeEvent } from '@/features/shifts/labels';
import { formatLocalDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Widget } from './Widget';

/**
 * The next seven days of the activity calendar (phase 29): shifts that start, handovers,
 * the last day to close a month and the garbage paydays (phase 41).
 */
export function WeekCard() {
  return (
    <Widget name="week" title="Esta semana en el edificio">
      {(week, { today }) => (
        <Card size="sm" role="region" aria-labelledby="week">
          <CardHeader>
            <CardTitle>
              <h2 id="week">Esta semana en el edificio</h2>
            </CardTitle>
            {week.days.length === 0 && (
              <CardDescription>Nada en los próximos 7 días.</CardDescription>
            )}
            <CardAction>
              <Button variant="ghost" size="sm" render={<Link to="/shifts/calendar" />}>
                Calendario
              </Button>
            </CardAction>
          </CardHeader>
          {week.days.length > 0 && (
            <CardContent>
              <ol className="flex flex-col gap-3">
                {week.days.map((day) => (
                  <li key={day.date} className="flex flex-col gap-1">
                    <h3 className="font-medium first-letter:uppercase">
                      {day.date === today ? 'Hoy' : formatLocalDate(day.date)}
                    </h3>
                    <ul className="flex flex-col gap-1">
                      {day.events.map((event, index) => (
                        <li
                          key={index}
                          className="flex items-start gap-2 [&_svg]:mt-0.5 [&_svg]:size-3.5"
                        >
                          <span
                            aria-hidden
                            className={cn(needsAttention(event) && 'text-destructive')}
                          >
                            {KINDS[event.kind].icon}
                          </span>
                          <span>{describeEvent(event)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </CardContent>
          )}
        </Card>
      )}
    </Widget>
  );
}
