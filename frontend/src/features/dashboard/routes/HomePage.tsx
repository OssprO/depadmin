import type { DashboardAudience } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { NoticesCard } from '@/features/notices/components/NoticesCard';
import { CurrentShiftCard } from '@/features/shifts/components/CurrentShiftCard';
import { useWideScreen } from '@/lib/use-media-query';
import { useCurrentUser } from '@/lib/use-session';
import { userLabel } from '@/lib/user-label';
import { dashboardQueryOptions } from '../api';
import { type Card, ORDER } from '../order';
import { BiggestExpensesCard } from '../components/BiggestExpensesCard';
import { CashCard } from '../components/CashCard';
import { CollectionCard } from '../components/CollectionCard';
import { ExpensesCard } from '../components/ExpensesCard';
import { MyUnitCard } from '../components/MyUnitCard';
import { PendingTasksCard } from '../components/PendingTasksCard';
import { RatesCard } from '../components/RatesCard';
import { SystemCard } from '../components/SystemCard';
import { WeekCard } from '../components/WeekCard';

const CARDS: Record<Card, () => ReactNode> = {
  system: () => <SystemCard />,
  pending: () => <PendingTasksCard />,
  myUnit: () => <MyUnitCard />,
  collection: () => <CollectionCard />,
  cash: () => <CashCard />,
  shift: () => <CurrentShiftCard />,
  week: () => <WeekCard />,
  expenses: () => <ExpensesCard />,
  biggest: () => <BiggestExpensesCard />,
  rates: () => <RatesCard />,
};

/** A card that may render nothing takes no room, and no gap, in its column. */
const slot = ([card]: readonly [Card, string]) => (
  <div key={card} data-card={card} className="flex flex-col gap-4 empty:hidden">
    {CARDS[card]()}
  </div>
);

/**
 * The home (phase 41): the notices first for everyone, then the widgets in the order of
 * whose home it is. The building's figures come in one request (`GetDashboard`); the shift,
 * the pending tasks and the notices keep their own.
 */
export function HomePage() {
  const user = useCurrentUser();
  const wide = useWideScreen();
  const dashboard = useQuery(dashboardQueryOptions);
  // Until the home answers, an owner's is an owner's: whether it administers comes with it.
  const audience: DashboardAudience = dashboard.data?.audience ?? user.role;
  const order = ORDER[audience];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">Hola, {userLabel(user)}</h1>
      <div className="empty:hidden">
        <NoticesCard />
      </div>
      {dashboard.isPending && (
        <p className="text-xs/relaxed text-muted-foreground">Cargando el inicio…</p>
      )}
      {dashboard.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs/relaxed text-muted-foreground">
            No se pudieron cargar las cifras del edificio.
          </p>
          <Button variant="outline" size="sm" onClick={() => void dashboard.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {wide ? (
        <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6">
          <div className="flex flex-col gap-4 lg:gap-6">
            {order.filter(([, column]) => column === 'main').map(slot)}
          </div>
          <div className="flex flex-col gap-4 lg:gap-6">
            {order.filter(([, column]) => column === 'side').map(slot)}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">{order.map(slot)}</div>
      )}
    </div>
  );
}
