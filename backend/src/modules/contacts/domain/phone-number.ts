import { ValidationError } from '../../../shared-kernel/index.js';

/** What people write between the digits: spaces, dashes, dots, parentheses. */
const SEPARATORS = /[\s\-.()]/g;

/**
 * A Mexican phone number, kept as its 10 digits (every number in Mexico has ten since 2019,
 * mobile or not). It accepts them as people write them, with separators and with the country
 * code (+52, and the old +521 of mobiles), and calls or opens WhatsApp with +52.
 */
export class PhoneNumber {
  private constructor(readonly digits: string) {}

  static parse(written: string): PhoneNumber {
    const digits = written.trim().replace(SEPARATORS, '').replace(/^\+/, '');
    const national = /^(?:521?)?(\d{10})$/.exec(digits)?.[1];
    if (!national) {
      throw new ValidationError('PHONE_INVALID', `"${written}" is not a 10-digit phone number`);
    }
    return new PhoneNumber(national);
  }

  toString(): string {
    return this.digits;
  }
}
