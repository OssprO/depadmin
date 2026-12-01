import {
  type ParameterReformRequest,
  type RateChangeParams,
  ratesResponseSchema,
  reformSchema,
  reformsResponseSchema,
  votingRulesResponseSchema,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getJson, sendJson } from '@/lib/http';

export const ratesQueryOptions = queryOptions({
  queryKey: ['rates'],
  queryFn: () => getJson('/rates', ratesResponseSchema),
});

/** The majority and the days to vote, with their history (ADR-0038). */
export const votingRulesQueryOptions = queryOptions({
  queryKey: ['voting-rules'],
  queryFn: () => getJson('/voting-rules', votingRulesResponseSchema),
});

/** The parameters' reforms, newest first; a draft only to its proposer. */
export const parameterReformsQueryOptions = queryOptions({
  queryKey: ['reforms', 'parameters'],
  queryFn: () => getJson('/parameters/reforms', reformsResponseSchema),
});

/** A change shows in the rates, in the book's suggested amounts and in the audit log. */
function useRefreshRates() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [ratesQueryOptions.queryKey, ['months'], ['audit-log']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}

/** The shift administrator proposes a parameter's new value, to vote (phase 27b). */
export function useProposeParameterChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ParameterReformRequest) =>
      sendJson('POST', '/parameters/reforms', body, reformSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reforms'] }),
  });
}

/** Only a change agreed in an assembly before the votes; a voted one goes from its reform. */
export function useWithdrawRateChange() {
  const refresh = useRefreshRates();
  return useMutation({
    mutationFn: ({ rate, from }: RateChangeParams) =>
      apiFetch(`/rates/changes/${rate}/${from}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}
