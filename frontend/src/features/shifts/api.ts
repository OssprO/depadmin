import {
  activityCalendarSchema,
  type CreateDelegationRequest,
  currentShiftResponseSchema,
  shiftCalendarResponseSchema,
  shiftDelegationSchema,
  type TemporaryDelegationRequest,
  temporaryDelegationResponseSchema,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getJson, sendJson } from '@/lib/http';

export const currentShiftQueryOptions = queryOptions({
  queryKey: ['shifts', 'current'],
  queryFn: () => getJson('/shifts/current', currentShiftResponseSchema),
});

export function shiftCalendarQueryOptions(from: string, to: string) {
  return queryOptions({
    queryKey: ['shifts', 'calendar', from, to],
    queryFn: () =>
      getJson(
        `/shifts/calendar?${new URLSearchParams({ from, to }).toString()}`,
        shiftCalendarResponseSchema,
      ),
  });
}

/** A delegation changes the calendar, the charges and the audit log. */
function useRefreshAfterDelegation() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shifts'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-log'] }),
    ]);
}

export function useDelegateShift() {
  const refresh = useRefreshAfterDelegation();
  return useMutation({
    mutationFn: (body: CreateDelegationRequest) =>
      sendJson('POST', '/shifts/delegations', body, shiftDelegationSchema),
    onSuccess: refresh,
  });
}

export function useCancelDelegation() {
  const refresh = useRefreshAfterDelegation();
  return useMutation({
    mutationFn: (id: string) =>
      sendJson('POST', `/shifts/delegations/${id}/cancel`, undefined, shiftDelegationSchema),
    onSuccess: refresh,
  });
}

/** The current period's temporary delegation (phase 35, ADR-0045), for everyone. */
export const temporaryDelegationQueryOptions = queryOptions({
  queryKey: ['shifts', 'temporary-delegation'],
  queryFn: () => getJson('/shifts/temporary-delegation', temporaryDelegationResponseSchema),
});

/** Who covers changes who may write the book and govern, so every screen asks again. */
function useRefreshAfterCover() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [['shifts'], ['months'], ['history'], ['audit-log'], ['reforms'], ['notices']].map(
        (queryKey) => queryClient.invalidateQueries({ queryKey }),
      ),
    );
}

export function useRequestCover() {
  const refresh = useRefreshAfterCover();
  return useMutation({
    mutationFn: async (body: TemporaryDelegationRequest) => {
      await apiFetch('/shifts/temporary-delegations', { method: 'POST', body });
    },
    onSuccess: refresh,
  });
}

export type CoverStep = 'accept' | 'reject' | 'withdraw' | 'end';

export function useCoverStep() {
  const refresh = useRefreshAfterCover();
  return useMutation({
    mutationFn: async ({ id, step }: { id: string; step: CoverStep }) => {
      await apiFetch(`/shifts/temporary-delegations/${id}/${step}`, { method: 'POST' });
    },
    onSuccess: refresh,
  });
}

/** What happens in the building each day of a month (phase 29); everyone may read it. */
export const activityCalendarQueryOptions = (month: string) =>
  queryOptions({
    queryKey: ['shifts', 'activity', month],
    queryFn: () =>
      getJson(
        `/activity-calendar?${new URLSearchParams({ month }).toString()}`,
        activityCalendarSchema,
      ),
  });

/** The shift schedule of a range as a PDF, to share. */
export async function fetchSchedulePdf(from: string, to: string): Promise<File> {
  const response = await apiFetch(`/shifts.pdf?${new URLSearchParams({ from, to }).toString()}`);
  return new File([await response.blob()], `turnos-${from}-a-${to}.pdf`, {
    type: 'application/pdf',
  });
}
