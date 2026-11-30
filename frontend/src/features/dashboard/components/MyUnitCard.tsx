import { CaretRightIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { accountQueryOptions } from '@/features/accounts/api';
import { buildingToday, formatMoney, formatMonth } from '@/lib/format';
import { useCurrentUser } from '@/lib/use-session';

/**
 * What the account's depto has to pay (ADR-0035): this month's charges and what is left from
 * earlier ones. The app's side of the payment reminder, which goes by email on the 1st. It
 * shows only to the accounts of a depto, and only when something is unpaid.
 */
export function MyUnitCard() {
  const { unit } = useCurrentUser();
  if (unit === null) return null;
  return <UnitDues unit={unit} />;
}

function UnitDues({ unit }: { unit: number }) {
  const account = useQuery(accountQueryOptions(unit));
  if (!account.isSuccess || account.data.outstanding <= 0) return null;

  const thisMonth = buildingToday().slice(0, 7);
  const unpaid = account.data.lines.filter((line) => line.outstanding > 0);
  const sum = (lines: typeof unpaid) => lines.reduce((total, line) => total + line.outstanding, 0);
  const current = sum(unpaid.filter((line) => line.month === thisMonth));
  const earlier = sum(unpaid.filter((line) => line.month < thisMonth));

  return (
    <Card size="sm" role="region" aria-labelledby="my-unit">
      <CardHeader>
        <CardTitle>
          <h2 id="my-unit">Tu depto</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Link to="/accounts/$unit" params={{ unit }} className="flex items-center gap-3 py-1">
          <span className="flex flex-1 flex-col gap-1">
            <span className="font-medium">
              Depto {unit}: {formatMoney(account.data.outstanding)} por pagar
            </span>
            {current > 0 && (
              <span className="text-muted-foreground">
                De {formatMonth(thisMonth)}: {formatMoney(current)}
              </span>
            )}
            {earlier > 0 && (
              <span className="text-muted-foreground">De antes: {formatMoney(earlier)}</span>
            )}
          </span>
          <CaretRightIcon className="text-muted-foreground" aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
