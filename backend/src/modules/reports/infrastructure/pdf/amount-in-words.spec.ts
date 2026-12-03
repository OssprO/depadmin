import { describe, expect, it } from 'vitest';
import { Money } from '../../../../shared-kernel/index.js';
import { amountInWords, numberInWords } from './amount-in-words.js';

describe('numberInWords', () => {
  it.each([
    [0, 'CERO'],
    [1, 'UN'],
    [7, 'SIETE'],
    [10, 'DIEZ'],
    [15, 'QUINCE'],
    [16, 'DIECISÉIS'],
    [20, 'VEINTE'],
    [21, 'VEINTIÚN'],
    [22, 'VEINTIDÓS'],
    [30, 'TREINTA'],
    [31, 'TREINTA Y UN'],
    [99, 'NOVENTA Y NUEVE'],
    [100, 'CIEN'],
    [101, 'CIENTO UN'],
    [115, 'CIENTO QUINCE'],
    [150, 'CIENTO CINCUENTA'],
    [500, 'QUINIENTOS'],
    [700, 'SETECIENTOS'],
    [999, 'NOVECIENTOS NOVENTA Y NUEVE'],
    [1000, 'MIL'],
    [1001, 'MIL UN'],
    [1200, 'MIL DOSCIENTOS'],
    [2100, 'DOS MIL CIEN'],
    [21_000, 'VEINTIÚN MIL'],
    [31_000, 'TREINTA Y UN MIL'],
    [100_000, 'CIEN MIL'],
    [101_000, 'CIENTO UN MIL'],
    [999_999, 'NOVECIENTOS NOVENTA Y NUEVE MIL NOVECIENTOS NOVENTA Y NUEVE'],
    [1_000_000, 'UN MILLÓN'],
    [1_000_001, 'UN MILLÓN UN'],
    [2_500_000, 'DOS MILLONES QUINIENTOS MIL'],
    [21_000_000, 'VEINTIÚN MILLONES'],
  ])('writes %i as «%s»', (n, words) => {
    expect(numberInWords(n)).toBe(words);
  });

  it('refuses what it cannot write', () => {
    expect(() => numberInWords(-1)).toThrow(RangeError);
    expect(() => numberInWords(1.5)).toThrow(RangeError);
    expect(() => numberInWords(1_000_000_000)).toThrow(RangeError);
  });
});

describe('amountInWords', () => {
  const words = (centavos: number) => amountInWords(Money.ofCentavos(centavos));

  it('writes pesos and centavos as a receipt does', () => {
    expect(words(70_000)).toBe('SETECIENTOS PESOS 00/100 M.N.');
    expect(words(120_050)).toBe('MIL DOSCIENTOS PESOS 50/100 M.N.');
    expect(words(100)).toBe('UN PESO 00/100 M.N.');
    expect(words(2_100)).toBe('VEINTIÚN PESOS 00/100 M.N.');
    expect(words(5)).toBe('CERO PESOS 05/100 M.N.');
    expect(words(100_000_000)).toBe('UN MILLÓN DE PESOS 00/100 M.N.');
    expect(words(100_000_100)).toBe('UN MILLÓN UN PESOS 00/100 M.N.');
  });
});
