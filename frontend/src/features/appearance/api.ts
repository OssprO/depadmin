import {
  currentPaletteResponseSchema,
  paletteScheduleSchema,
  paletteSchedulesResponseSchema,
  type SchedulePaletteRequest,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { getJson, sendJson, apiFetch } from '@/lib/http';

/** Today's palette (public). A palette starts at midnight, so it is asked again each hour. */
export const currentPaletteQueryOptions = queryOptions({
  queryKey: ['appearance', 'current'],
  queryFn: () => getJson('/appearance/palette', currentPaletteResponseSchema),
  staleTime: 60 * 60 * 1000,
  refetchInterval: 60 * 60 * 1000,
  retry: false,
});

export const paletteSchedulesQueryOptions = queryOptions({
  queryKey: ['appearance', 'schedules'],
  queryFn: () => getJson('/appearance/palettes', paletteSchedulesResponseSchema),
});

const useRefresh = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['appearance'] }),
      queryClient.invalidateQueries({ queryKey: ['audit-log'] }),
    ]);
};

export function useSchedulePalette() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: SchedulePaletteRequest) =>
      sendJson('POST', '/appearance/palettes', body, paletteScheduleSchema),
    onSuccess: refresh,
  });
}

export function useRemovePaletteSchedule() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/appearance/palettes/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}
