import { describe, expect, it } from 'vitest';
import { Instant, LocalDate, Money } from '../../../../shared-kernel/index.js';
import { ReactPdfDocumentRenderer } from './react-pdf-document-renderer.js';

const pages = (pdf: Uint8Array) =>
  (new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g) ?? []).length;

describe('ReactPdfDocumentRenderer', () => {
  it('lays the version in force out on as many letter pages as it needs', async () => {
    const rule = '- Fuera de estos horarios no se permite poner música → ni hacer ruido.';
    const sections = Array.from(
      { length: 12 },
      (_, i) => `## Apartado ${i + 1}\n${Array.from({ length: 8 }, () => rule).join('\n')}`,
    );
    const pdf = await new ReactPdfDocumentRenderer().render({
      version: {
        kind: 'AGREEMENTS',
        number: 1,
        origin: 'INITIAL',
        text: `La cuota es de {{cuota}}.\n\n${sections.join('\n\n')}`,
        effectiveFrom: LocalDate.parse('2026-08-01'),
        reason: 'Rol de administración 2026-2028',
        recordedAt: Instant.ofEpochMillis(0),
        recordedBy: 'u-admin',
        reformId: null,
      },
      validUntil: null,
      parameters: {
        cuota: Money.ofPesos(700),
        limpieza: Money.ofPesos(270),
        basura: Money.ofPesos(150),
        multa: Money.ofPesos(500),
      },
      generatedAt: Instant.ofEpochMillis(Date.parse('2026-12-01T18:00:00Z')),
    });

    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    expect(pages(pdf)).toBeGreaterThan(1);
  }, 20_000);
});
