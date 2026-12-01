import type { DocumentKind } from '@depadmin/shared';
import { DOCUMENT_SLUGS } from './labels';

/** Where a reform's page is: under its document, or under the parameters. */
export function reformLink(reform: { readonly id: string; readonly kind: DocumentKind | null }) {
  return reform.kind
    ? ({
        to: '/rules/$slug/reforms/$id',
        params: { slug: DOCUMENT_SLUGS[reform.kind], id: reform.id },
      } as const)
    : ({ to: '/parameters/reforms/$id', params: { id: reform.id } } as const);
}
