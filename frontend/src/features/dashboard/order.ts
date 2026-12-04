import type { DashboardAudience } from '@depadmin/shared';

export type Card =
  | 'system'
  | 'pending'
  | 'myUnit'
  | 'collection'
  | 'cash'
  | 'shift'
  | 'week'
  | 'expenses'
  | 'biggest'
  | 'rates';

/**
 * The order of the home for each account (phase 41), first to last on the phone. From a
 * tablet up, the cards marked `main` stack on the left and the rest on the right, each
 * column on its own, so neither leaves gaps beside the other's tall cards.
 */
export const ORDER: Record<DashboardAudience, readonly (readonly [Card, 'main' | 'side'])[]> = {
  // An owner first sees its depto and how the building collects.
  OWNER: [
    ['myUnit', 'main'],
    ['collection', 'side'],
    ['pending', 'main'],
    ['cash', 'side'],
    ['week', 'main'],
    ['shift', 'main'],
    ['expenses', 'side'],
    ['biggest', 'side'],
    ['rates', 'side'],
  ],
  READER: [
    ['myUnit', 'main'],
    ['collection', 'side'],
    ['cash', 'side'],
    ['week', 'main'],
    ['shift', 'main'],
    ['expenses', 'side'],
    ['biggest', 'side'],
    ['rates', 'side'],
  ],
  // Whoever administers, what to do now and this week.
  ADMINISTRATOR: [
    ['pending', 'main'],
    ['week', 'side'],
    ['shift', 'main'],
    ['cash', 'side'],
    ['collection', 'side'],
    ['expenses', 'main'],
    ['myUnit', 'main'],
    ['biggest', 'side'],
    ['rates', 'side'],
  ],
  // The superadmin, the state of the system.
  SUPERADMIN: [
    ['system', 'main'],
    ['pending', 'side'],
    ['cash', 'side'],
    ['shift', 'main'],
    ['collection', 'side'],
    ['week', 'main'],
    ['expenses', 'main'],
    ['biggest', 'side'],
    ['rates', 'side'],
  ],
};
