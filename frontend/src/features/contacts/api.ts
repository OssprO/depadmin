import {
  type BuildingServiceRequest,
  buildingServiceSchema,
  directorySchema,
  type NewUnitContactRequest,
  type UnitContactRequest,
  unitContactSchema,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getJson, sendJson } from '@/lib/http';

/** The agenda (phase 34): for the owners and the superadmin. */
export const directoryQueryOptions = queryOptions({
  queryKey: ['contacts'],
  queryFn: () => getJson('/contacts', directorySchema),
});

/** Each change shows in the agenda and in the audit log. */
function useDirectoryMutation<Variables>(mutationFn: (variables: Variables) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all(
        [directoryQueryOptions.queryKey, ['audit-log']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export const useAddUnitContact = () =>
  useDirectoryMutation((body: NewUnitContactRequest) =>
    sendJson('POST', '/contacts/units', body, unitContactSchema),
  );

export const useReviseUnitContact = () =>
  useDirectoryMutation(({ id, body }: { id: string; body: UnitContactRequest }) =>
    sendJson('PUT', `/contacts/units/${id}`, body, unitContactSchema),
  );

export const useRemoveUnitContact = () =>
  useDirectoryMutation((id: string) => apiFetch(`/contacts/units/${id}`, { method: 'DELETE' }));

export const useAddService = () =>
  useDirectoryMutation((body: BuildingServiceRequest) =>
    sendJson('POST', '/contacts/services', body, buildingServiceSchema),
  );

export const useReviseService = () =>
  useDirectoryMutation(({ id, body }: { id: string; body: BuildingServiceRequest }) =>
    sendJson('PUT', `/contacts/services/${id}`, body, buildingServiceSchema),
  );

export const useRemoveService = () =>
  useDirectoryMutation((id: string) => apiFetch(`/contacts/services/${id}`, { method: 'DELETE' }));
