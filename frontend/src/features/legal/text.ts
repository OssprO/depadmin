import type { LegalVersionSummary } from '@depadmin/shared';
import { dayKey, formatFullDate } from '@/lib/format';

/** «publicada el 3 de diciembre de 2026», in the building's day. */
export const publishedOn = (version: Pick<LegalVersionSummary, 'publishedAt'>) =>
  `publicada el ${formatFullDate(dayKey(version.publishedAt))}`;
