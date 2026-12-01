import { type DocumentVersionSummary, parseDocument } from '@depadmin/shared';
import { formatFullDate } from '@/lib/format';

/** The sections of a text, to jump between them. */
export function sectionsOf(text: string) {
  return parseDocument(text).filter((block) => block.kind === 'section');
}

/** "Vigente desde el 14 de enero de 2023", or the days it was in force. */
export function validityOf(version: DocumentVersionSummary): string {
  const from = formatFullDate(version.effectiveFrom);
  return version.validUntil
    ? `Vigente del ${from} al ${formatFullDate(version.validUntil)}`
    : `Vigente desde el ${from}`;
}
