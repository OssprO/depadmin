import {
  type AcceptTermsRequest,
  type LegalDocument,
  legalAcceptancesResponseSchema,
  legalDocumentResponseSchema,
  legalVersionSchema,
  type PublishLegalVersionRequest,
  termsStatusSchema,
} from '@depadmin/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getJson, sendJson } from '@/lib/http';
import { useSessionStore } from '@/lib/use-session';

/** Public: the version in force and the list of them. */
export const legalDocumentQueryOptions = (document: LegalDocument) =>
  queryOptions({
    queryKey: ['legal', 'documents', document],
    queryFn: () => getJson(`/legal/documents/${document}`, legalDocumentResponseSchema),
  });

export const legalVersionQueryOptions = (document: LegalDocument, number: number) =>
  queryOptions({
    queryKey: ['legal', 'documents', document, number],
    queryFn: () => getJson(`/legal/documents/${document}/versions/${number}`, legalVersionSchema),
    staleTime: Infinity,
  });

/** What the signed-in account has yet to accept. */
export const termsStatusQueryOptions = queryOptions({
  queryKey: ['legal', 'acceptance'],
  queryFn: () => getJson('/legal/acceptance', termsStatusSchema),
});

export const legalAcceptancesQueryOptions = queryOptions({
  queryKey: ['legal', 'acceptances'],
  queryFn: () => getJson('/legal/acceptances', legalAcceptancesResponseSchema),
});

/**
 * «Acepto». Then every screen may load: the queries that failed while the terms were pending
 * are asked again.
 */
export function useAcceptTerms() {
  const queryClient = useQueryClient();
  const session = useSessionStore();
  return useMutation({
    mutationFn: (body: AcceptTermsRequest) =>
      apiFetch('/legal/acceptance', { method: 'POST', body }),
    onSuccess: async () => {
      session.setMustAcceptTerms(false);
      await queryClient.resetQueries();
    },
  });
}

export function usePublishLegalVersion(document: LegalDocument) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PublishLegalVersionRequest) =>
      sendJson('POST', `/legal/documents/${document}/versions`, body, legalVersionSchema),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['legal'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-log'] }),
      ]),
  });
}
