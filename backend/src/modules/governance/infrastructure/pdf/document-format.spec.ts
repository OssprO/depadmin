import { inlinesOf } from '@depadmin/shared';
import { describe, expect, it } from 'vitest';
import { Instant, LocalDate, Money } from '../../../../shared-kernel/index.js';
import { filled, longDate, printable, timestamp } from './document-format.js';

describe('the text of a document’s PDF', () => {
  it('swaps what the standard fonts cannot draw for a near equivalent, or «?»', () => {
    expect(printable('Lunes a jueves → hasta las 22:00hrs. «Ñandú» – “sí” • 5 €')).toBe(
      'Lunes a jueves -> hasta las 22:00hrs. «Ñandú» – “sí” • 5 €',
    );
    expect(printable('Hasta 10 °C − 2 ✓ 🐶')).toBe('Hasta 10 °C - 2 v ?');
  });

  it('fills the parameters with the amounts, or says they are not set yet', () => {
    const values = {
      cuota: Money.ofPesos(700),
      limpieza: null,
      basura: Money.ofPesos(150),
      multa: Money.ofPesos(500),
    };
    expect(filled(inlinesOf('Cuota de {{cuota}}, limpieza de {{limpieza}}.'), values)).toBe(
      'Cuota de $700.00, limpieza de (sin definir).',
    );
  });

  it('writes its dates in words, in the building’s time zone', () => {
    expect(longDate(LocalDate.parse('2023-01-14'))).toBe('14 de enero de 2023');
    expect(timestamp(Instant.ofEpochMillis(Date.parse('2026-12-02T03:30:00Z')))).toBe(
      '1 de diciembre de 2026, 21:30',
    );
  });
});
