import { describe, expect, it } from 'vitest';
import {
  acceptTermsRequestSchema,
  hasPlaceholders,
  LEGAL_SUMMARY_MAX_LENGTH,
  publishLegalVersionRequestSchema,
} from './legal.js';

describe('publishLegalVersionRequestSchema', () => {
  it('takes a text and what changed, trimmed', () => {
    expect(
      publishLegalVersionRequestSchema.parse({
        text: '  ## Uso\n- Solo para el edificio.  ',
        summary: ' Primera versión ',
      }),
    ).toEqual({ text: '## Uso\n- Solo para el edificio.', summary: 'Primera versión' });
  });

  it('refuses parameters, an empty text and a long summary', () => {
    const parse = (text: string, summary = 'Cambio') =>
      publishLegalVersionRequestSchema.safeParse({ text, summary }).success;
    expect(parse('La cuota es {{cuota}}.')).toBe(false);
    expect(parse('   ')).toBe(false);
    expect(parse('Texto', 'x'.repeat(LEGAL_SUMMARY_MAX_LENGTH + 1))).toBe(false);
    expect(parse('Texto', 'x'.repeat(LEGAL_SUMMARY_MAX_LENGTH))).toBe(true);
  });
});

describe('hasPlaceholders', () => {
  it('finds any {{…}}, known or not', () => {
    expect(hasPlaceholders('{{multa}}')).toBe(true);
    expect(hasPlaceholders('{{ correo }}')).toBe(true);
    expect(hasPlaceholders('llaves sueltas { y }')).toBe(false);
  });
});

describe('acceptTermsRequestSchema', () => {
  it('takes each document once', () => {
    const versions = (...documents: string[]) =>
      acceptTermsRequestSchema.safeParse({
        versions: documents.map((document) => ({ document, number: 1 })),
      }).success;
    expect(versions('TERMS_OF_USE', 'PRIVACY_NOTICE')).toBe(true);
    expect(versions('PRIVACY_NOTICE')).toBe(true);
    expect(versions('TERMS_OF_USE', 'TERMS_OF_USE')).toBe(false);
    expect(versions()).toBe(false);
  });
});
