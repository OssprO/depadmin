import {
  cashCountResponseSchema,
  type SaveCashCountRequest,
  savedCashCountSchema,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getJson, sendJson } from '@/lib/http';

/** The caller's own last count (phase 38); nobody else's can be asked for. */
export const cashCountQueryOptions = queryOptions({
  queryKey: ['cash-count'],
  queryFn: () => getJson('/tools/cash-count', cashCountResponseSchema),
});

/** Keeps the count, replacing the last one. Not audited: it is private. */
export function useSaveCashCount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveCashCountRequest) =>
      sendJson('PUT', '/tools/cash-count', body, savedCashCountSchema),
    onSuccess: (saved) => queryClient.setQueryData(cashCountQueryOptions.queryKey, { saved }),
  });
}

/** «Borrar lo guardado». */
export function useClearCashCount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch('/tools/cash-count', { method: 'DELETE' }),
    onSuccess: () => queryClient.setQueryData(cashCountQueryOptions.queryKey, { saved: null }),
  });
}
