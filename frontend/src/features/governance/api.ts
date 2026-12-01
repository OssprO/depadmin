import {
  type DocumentKind,
  documentVersionSchema,
  governingDocumentSchema,
  type InitialVersionRequest,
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
