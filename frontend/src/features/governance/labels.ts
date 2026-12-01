import type { DocumentKind, DocumentParameter, ReformStatus } from '@depadmin/shared';

/** The two documents, by the slug their address uses. */
export const DOCUMENTS = {
  'house-rules': {
    kind: 'HOUSE_RULES',
    title: 'Reglamento interno',
    description: 'Convivencia: áreas comunes, ruido, seguridad, mascotas',
  },
  agreements: {
    kind: 'AGREEMENTS',
    title: 'Ley de acuerdos',
    description: 'Cómo se administra el edificio: turnos, cuotas y multas',
  },
} as const satisfies Record<string, { kind: DocumentKind; title: string; description: string }>;

export type DocumentSlug = keyof typeof DOCUMENTS;

export const isDocumentSlug = (slug: string): slug is DocumentSlug =>
  Object.hasOwn(DOCUMENTS, slug);

export const DOCUMENT_TITLES: Record<DocumentKind, string> = {
  HOUSE_RULES: DOCUMENTS['house-rules'].title,
  AGREEMENTS: DOCUMENTS.agreements.title,
};

/** What each parameter stands for, as the screen explains it. */
export const PARAMETER_TITLES: Record<DocumentParameter, string> = {
  cuota: 'Cuota mensual',
  limpieza: 'Limpieza por visita',
  basura: 'Basura por semana',
  multa: 'Multa por no tomar el turno, por mes',
};

/** The address of a document, by its kind. */
export const DOCUMENT_SLUGS: Record<DocumentKind, DocumentSlug> = {
  HOUSE_RULES: 'house-rules',
  AGREEMENTS: 'agreements',
};

export const REFORM_STATUS: Record<ReformStatus, string> = {
  DRAFT: 'Borrador',
  VOTING: 'En votación',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  WITHDRAWN: 'Retirada',
  OUTDATED: 'Desactualizada',
};

/** «Reforma del reglamento interno». */
export const OF_DOCUMENT: Record<DocumentKind, string> = {
  HOUSE_RULES: 'del reglamento interno',
  AGREEMENTS: 'de la ley de acuerdos',
};
