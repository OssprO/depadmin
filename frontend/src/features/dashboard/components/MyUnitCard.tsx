import type { FeeStatus } from '@depadmin/shared';
import {
  CaretRightIcon,
  CheckCircleIcon,
  ClockIcon,
  MinusCircleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatShiftMonths } from '@/features/shifts/labels';
import { formatMoney, formatMonth, formatMonthShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Widget } from './Widget';

/** How a month's fee was paid: a mark that differs in shape, not only in color, and words. */
const FEES: Record<FeeStatus, { icon: ReactNode; label: string; className?: string }> = {
  ON_TIME: { icon: <CheckCircleIcon weight="fill" />, label: 'a tiempo' },
  LATE: { icon: <ClockIcon weight="bold" />, label: 'tarde' },
  OWED: {
    icon: <WarningCircleIcon weight="bold" />,
    label: 'pendiente',
    className: 'text-destructive',
  },
  NONE: { icon: <MinusCircleIcon />, label: 'sin cuota', className: 'text-muted-foreground' },
};

/**
 * The caller's depto (phases 25b and 41): what it owes, this month's and from before (the
 * app's side of the reminder emailed on the 1st), its next shift, and how it paid each
 * month's fee over the last year. Only for the accounts of a depto.
 */
export function MyUnitCard() {
  return (
    <Widget name="myUnit" title="Tu depto">
      {(mine, { month }) => (
        <Card size="sm" role="region" aria-labelledby="my-unit">
          <CardHeader>
            <CardTitle>
              <h2 id="my-unit">Tu depto</h2>
            </CardTitle>
            <CardDescription>Depto {mine.unit}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {mine.outstanding > 0 ? (
              <Link
                to="/accounts/$unit"
                params={{ unit: mine.unit }}
                className="flex items-center gap-3 py-1"
              >
                <span className="flex flex-1 flex-col gap-1">
                  <span className="font-medium">
                    Depto {mine.unit}: {formatMoney(mine.outstanding)} por pagar
                  </span>
                  {mine.thisMonth > 0 && (
                    <span className="text-muted-foreground">
                      De {formatMonth(month)}: {formatMoney(mine.thisMonth)}
                    </span>
                  )}
                  {mine.earlier > 0 && (
                    <span className="text-muted-foreground">
                      De antes: {formatMoney(mine.earlier)}
                    </span>
                  )}
                </span>
                <CaretRightIcon className="text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <Link
                to="/accounts/$unit"
                params={{ unit: mine.unit }}
                className="flex items-center gap-3 py-1"
              >
                <span className="flex-1 font-medium">Al corriente: no debe nada.</span>
                <CaretRightIcon className="text-muted-foreground" aria-hidden />
              </Link>
            )}
            {mine.nextShift && (
              <p>
                <span className="font-medium">
                  {mine.nextShift.current ? 'Tu turno es el actual' : 'Tu próximo turno'}
                </span>
                : {formatShiftMonths(mine.nextShift.start, mine.nextShift.end)}.
              </p>
            )}
            {mine.payments.length > 0 && (
              <section aria-labelledby="my-payments" className="flex flex-col gap-2">
                <h3 id="my-payments" className="text-muted-foreground">
                  Pagos de la cuota, mes por mes
                </h3>
                <ol className="grid grid-cols-6 gap-1 text-center">
                  {mine.payments.map(({ month: paid, fee }) => (
                    <li
                      key={paid}
                      aria-label={`${formatMonth(paid)}: ${FEES[fee].label}`}
                      className={cn(
                        'flex flex-col items-center gap-0.5 rounded-sm border py-1 [&_svg]:size-4',
                        FEES[fee].className,
                      )}
                    >
                      {FEES[fee].icon}
                      <span aria-hidden className="text-[11px]">
                        {formatMonthShort(paid)}
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground [&_svg]:size-3.5">
                  {(['ON_TIME', 'LATE', 'OWED'] as const).map((fee) => (
                    <span key={fee} className="flex items-center gap-1">
                      <span aria-hidden className={FEES[fee].className}>
                        {FEES[fee].icon}
                      </span>
                      {FEES[fee].label}
                    </span>
                  ))}
                </p>
              </section>
            )}
          </CardContent>
        </Card>
      )}
    </Widget>
  );
}
