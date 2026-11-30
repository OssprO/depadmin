import { type Attachment, attachmentSchema } from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/http';

const pathOf = (movementId: string, fileId?: string) =>
  `/movements/${movementId}/attachments${fileId ? `/${fileId}` : ''}`;

/**
 * A row's file, fetched with the session and kept by the query cache: a file never changes
 * under its id. The app shows it from memory, never from a public address (ADR-0036).
 */
export function attachmentFileQueryOptions(movementId: string, attachment: Attachment) {
  return queryOptions({
    queryKey: ['attachment', attachment.id],
    queryFn: async () => {
      const response = await apiFetch(pathOf(movementId, attachment.id));
      return new File([await response.blob()], attachment.name, { type: attachment.mediaType });
    },
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
  });
}

/** Adding or removing a file changes the month's rows, and the audit log. */
function useRefreshRows() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [['months'], ['audit-log']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export function useAttachFile() {
  const refresh = useRefreshRows();
  return useMutation({
    mutationFn: async ({ movementId, file }: { movementId: string; file: File }) => {
      const body = new FormData();
      body.append('file', file, file.name);
      const response = await apiFetch(pathOf(movementId), { method: 'POST', body });
      return attachmentSchema.parse(await response.json());
    },
    onSuccess: refresh,
  });
}

export function useRemoveAttachment() {
  const refresh = useRefreshRows();
  return useMutation({
    mutationFn: async ({ movementId, fileId }: { movementId: string; fileId: string }) => {
      await apiFetch(pathOf(movementId, fileId), { method: 'DELETE' });
    },
    onSuccess: refresh,
  });
}
