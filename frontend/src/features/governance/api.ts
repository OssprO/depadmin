import {
  type DocumentKind,
  documentVersionSchema,
  governingDocumentSchema,
  type InitialVersionRequest,
  pendingVotesSchema,
  type ReformDraftRequest,
  reformSchema,
  reformsResponseSchema,
  reformsToApplySchema,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getJson, sendJson } from '@/lib/http';

/** A document: its version in force and the list of them all (ADR-0037). */
export const documentQueryOptions = (kind: DocumentKind) =>
  queryOptions({
    queryKey: ['documents', kind],
    queryFn: () => getJson(`/documents/${kind}`, governingDocumentSchema),
  });

/** Any version, to read or compare. A version never changes but the initial one's correction. */
export const versionQueryOptions = (kind: DocumentKind, number: number) =>
  queryOptions({
    queryKey: ['documents', kind, 'versions', number],
    queryFn: () => getJson(`/documents/${kind}/versions/${number}`, documentVersionSchema),
  });

/** The superadmin's transcription, or its correction; it shows in the audit log too. */
export function useSetInitialVersion(kind: DocumentKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: InitialVersionRequest) =>
      sendJson('PUT', `/documents/${kind}/initial`, body, governingDocumentSchema),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['documents', kind] }),
        queryClient.invalidateQueries({ queryKey: ['audit-log'] }),
      ]),
  });
}

const FILE_NAMES: Record<DocumentKind, string> = {
  HOUSE_RULES: 'reglamento-interno.pdf',
  AGREEMENTS: 'ley-de-acuerdos.pdf',
};

/** The version in force as a PDF: the only one printed. */
export async function fetchDocumentPdf(kind: DocumentKind): Promise<File> {
  const response = await apiFetch(`/documents/${kind}/document.pdf`);
  return new File([await response.blob()], FILE_NAMES[kind], { type: 'application/pdf' });
}

/** A document's reforms, newest first; a draft only to its proposer (ADR-0038). */
export const reformsQueryOptions = (kind: DocumentKind) =>
  queryOptions({
    queryKey: ['reforms', kind],
    queryFn: () => getJson(`/documents/${kind}/reforms`, reformsResponseSchema),
  });

export const reformQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ['reform', id],
    queryFn: () => getJson(`/reforms/${id}`, reformSchema),
  });

/** What the caller's depto has yet to vote on, for _Pendientes_. */
export const pendingVotesQueryOptions = queryOptions({
  queryKey: ['reforms', 'pending'],
  queryFn: () => getJson('/reforms/pending', pendingVotesSchema),
});

/** Approved parameter changes waiting for the shift administrator, for _Pendientes_. */
export const reformsToApplyQueryOptions = queryOptions({
  queryKey: ['reforms', 'to-apply'],
  queryFn: () => getJson('/reforms/to-apply', reformsToApplySchema),
});

/**
 * A reform's change shows in its lists, its page, the pending tasks, the document, the
 * parameters (an applied change) and the log.
 */
function useRefreshReforms() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        ['reforms'],
        ['reform'],
        ['documents'],
        ['rates'],
        ['voting-rules'],
        ['months'],
        ['audit-log'],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export function useProposeReform(kind: DocumentKind) {
  const refresh = useRefreshReforms();
  return useMutation({
    mutationFn: (body: ReformDraftRequest) =>
      sendJson('POST', `/documents/${kind}/reforms`, body, reformSchema),
    onSuccess: refresh,
  });
}

export function useEditReform(id: string) {
  const refresh = useRefreshReforms();
  return useMutation({
    mutationFn: (body: ReformDraftRequest) => sendJson('PUT', `/reforms/${id}`, body, reformSchema),
    onSuccess: refresh,
  });
}

/** Publish, withdraw, update or unapply: a reform's step with no body. */
export function useReformStep(id: string, step: 'publish' | 'withdraw' | 'update' | 'unapply') {
  const refresh = useRefreshReforms();
  return useMutation({
    mutationFn: () => sendJson('POST', `/reforms/${id}/${step}`, undefined, reformSchema),
    onSuccess: refresh,
  });
}

export function useVote(id: string) {
  const refresh = useRefreshReforms();
  return useMutation({
    mutationFn: (inFavor: boolean) =>
      sendJson('POST', `/reforms/${id}/votes`, { inFavor }, reformSchema),
    onSuccess: refresh,
  });
}

/** The shift administrator applies an approved parameter change, from a month. */
export function useApplyReform(id: string) {
  const refresh = useRefreshReforms();
  return useMutation({
    mutationFn: (from: string) => sendJson('POST', `/reforms/${id}/apply`, { from }, reformSchema),
    onSuccess: refresh,
  });
}
