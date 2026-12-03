import type { LegalDocument } from '@depadmin/shared';

export const LEGAL_TITLES: Record<LegalDocument, string> = {
  TERMS_OF_USE: 'Términos de uso',
  PRIVACY_NOTICE: 'Aviso de privacidad',
};

/** In the address: `/legal/terms`, `/legal/privacy`. */
export const LEGAL_SLUGS = { TERMS_OF_USE: 'terms', PRIVACY_NOTICE: 'privacy' } as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[LegalDocument];

export function documentBySlug(slug: string): LegalDocument | undefined {
  return (Object.keys(LEGAL_SLUGS) as LegalDocument[]).find(
    (document) => LEGAL_SLUGS[document] === slug,
  );
}
