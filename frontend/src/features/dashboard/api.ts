import { dashboardSchema } from '@depadmin/shared';
import { queryOptions } from '@tanstack/react-query';
import { getJson } from '@/lib/http';

/** Every widget of the home in one request (phase 41); it changes as the books do. */
export const dashboardQueryOptions = queryOptions({
  queryKey: ['dashboard'],
  queryFn: () => getJson('/dashboard', dashboardSchema),
});
