import type { Money } from '../../../../shared-kernel/index.js';

// An amount with letters, as a receipt writes it: «SETECIENTOS PESOS 00/100 M.N.». Uppercase,
// and only characters the standard PDF fonts draw (É, Ó and Ú are in WinAnsi).

const UNITS = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
const TEENS = [
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
];
const TWENTIES = [
  'VEINTE',
  'VEINTIUNO',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
];
const TENS = [
  '',
  '',
  '',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
];
const HUNDREDS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
];

/** 1 to 99. */
function tens(n: number): string {
  if (n < 10) return UNITS[n]!;
  if (n < 20) return TEENS[n - 10]!;
  if (n < 30) return TWENTIES[n - 20]!;
  const unit = n % 10;
  return unit === 0 ? TENS[n / 10]! : `${TENS[Math.floor(n / 10)]!} Y ${UNITS[unit]!}`;
}

/**
 * 1 to 999. Before a noun («pesos», «mil») «uno» loses its end: «un», «veintiún», «treinta
 * y un», «ciento un».
 */
function hundreds(n: number, beforeNoun: boolean): string {
  if (n === 100) return 'CIEN';
  const rest = n % 100;
  const words = [HUNDREDS[Math.floor(n / 100)]!, rest === 0 ? '' : tens(rest)]
    .filter(Boolean)
    .join(' ');
  if (!beforeNoun) return words;
  return words.replace(/VEINTIUNO$/, 'VEINTIÚN').replace(/UNO$/, 'UN');
}

/** A whole number of pesos in words, as it goes before «pesos»: 0 to 999,999,999. */
export function numberInWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1_000_000_000) {
    throw new RangeError(`Cannot write ${n} in words`);
  }
  if (n === 0) return 'CERO';
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor(n / 1000) % 1000;
  const rest = n % 1000;
  const parts: string[] = [];
  if (millions === 1) parts.push('UN MILLÓN');
  else if (millions > 1) parts.push(`${hundreds(millions, true)} MILLONES`);
  if (thousands === 1) parts.push('MIL');
  else if (thousands > 1) parts.push(`${hundreds(thousands, true)} MIL`);
  if (rest > 0) parts.push(hundreds(rest, true));
  return parts.join(' ');
}

/** «SETECIENTOS PESOS 00/100 M.N.», «UN PESO 50/100 M.N.», «UN MILLÓN DE PESOS 00/100 M.N.». */
export function amountInWords(amount: Money): string {
  const { centavos } = amount;
  if (centavos < 0) throw new RangeError(`Cannot write a negative amount in words: ${centavos}`);
  const whole = Math.floor(centavos / 100);
  const cents = String(centavos % 100).padStart(2, '0');
  const noun = whole === 1 ? 'PESO' : whole > 0 && whole % 1_000_000 === 0 ? 'DE PESOS' : 'PESOS';
  return `${numberInWords(whole)} ${noun} ${cents}/100 M.N.`;
}
