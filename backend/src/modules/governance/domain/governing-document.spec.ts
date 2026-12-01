import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { Instant, LocalDate } from '../../../shared-kernel/index.js';
import { type DocumentVersion, GoverningDocument } from './governing-document.js';

const today = LocalDate.parse('2026-12-01');
const now = Instant.ofEpochMillis(Date.parse('2026-12-01T18:00:00Z'));
const minuta = {
  text: '## Ruido\r\n- Lunes a jueves, hasta las 22:00hrs.\r\n',
  effectiveFrom: LocalDate.parse('2023-01-14'),
  reason: '  Minuta de la reunión del 14 de enero de 2023 ',
};
const version = (number: number, effectiveFrom: string): DocumentVersion => ({
  kind: 'HOUSE_RULES',
  number,
  origin: 'INITIAL',
  text: `Versión ${number}`,
  effectiveFrom: LocalDate.parse(effectiveFrom),
  reason: 'Asamblea',
  recordedAt: now,
  recordedBy: 'u-admin',
  reformId: null,
});

describe('GoverningDocument', () => {
  it('has nothing in force until its initial version is captured, as written', () => {
    const rules = GoverningDocument.of('HOUSE_RULES', []);
    expect(rules.current).toBeNull();

    const { version: initial, before } = rules.setInitial(minuta, 'u-admin', today, now);

    expect(before).toBeNull();
    expect(initial).toEqual({
      kind: 'HOUSE_RULES',
      number: 1,
      origin: 'INITIAL',
      text: '## Ruido\n- Lunes a jueves, hasta las 22:00hrs.',
      effectiveFrom: minuta.effectiveFrom,
      reason: 'Minuta de la reunión del 14 de enero de 2023',
      recordedAt: now,
      recordedBy: 'u-admin',
      reformId: null,
    });
  });

  it('lets the initial version be corrected only while it is the only one', () => {
    const first = version(1, '2023-01-14');
    const corrected = GoverningDocument.of('HOUSE_RULES', [first]).setInitial(
      minuta,
      'u-admin',
      today,
      now,
    );
    expect(corrected.before).toBe(first);
    expect(corrected.version.number).toBe(1);

    const reformed = GoverningDocument.of('HOUSE_RULES', [version(2, '2027-03-01'), first]);
    expect(() => reformed.setInitial(minuta, 'u-admin', today, now)).toThrow(
      withCode('INITIAL_VERSION_LOCKED'),
    );
  });

  it('is in force from its latest version; each earlier one until the next took effect', () => {
    const first = version(1, '2023-01-14');
    const second = version(2, '2027-03-01');
    const rules = GoverningDocument.of('HOUSE_RULES', [second, first]);

    expect(rules.versions).toEqual([first, second]);
    expect(rules.current).toBe(second);
    expect(String(rules.validUntil(first))).toBe('2027-02-28');
    expect(rules.validUntil(second)).toBeNull();
    expect(rules.version(1)).toBe(first);
    expect(() => rules.version(3)).toThrow(withCode('DOCUMENT_VERSION_NOT_FOUND'));
  });

  it('refuses an empty text or reason, an unknown parameter and a date still to come', () => {
    const rules = GoverningDocument.of('AGREEMENTS', []);
    const set = (change: Partial<typeof minuta>) =>
      rules.setInitial({ ...minuta, ...change }, 'u-admin', today, now);

    expect(() => set({ text: ' \n ' })).toThrow(withCode('DOCUMENT_TEXT_INVALID'));
    expect(() => set({ text: 'x'.repeat(50_001) })).toThrow(withCode('DOCUMENT_TEXT_INVALID'));
    expect(() => set({ reason: '' })).toThrow(withCode('DOCUMENT_REASON_INVALID'));
    expect(() => set({ text: 'Se paga {{agua}} y {{cuota}}.' })).toThrow(
      withCode('DOCUMENT_PARAMETER_UNKNOWN'),
    );
    expect(() => set({ effectiveFrom: LocalDate.parse('2026-12-02') })).toThrow(
      withCode('DOCUMENT_DATE_IN_FUTURE'),
    );
    expect(set({ text: 'La cuota es de {{ cuota }} y la multa de {{multa}}.' }).version.text).toBe(
      'La cuota es de {{ cuota }} y la multa de {{multa}}.',
    );
  });
});
