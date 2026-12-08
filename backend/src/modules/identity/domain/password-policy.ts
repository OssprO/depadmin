import { ValidationError } from '../../../shared-kernel/index.js';

/**
 * Port: the passwords too common to accept (ASVS 2.1.7, phase 43): the most used ones in
 * breaches, as published lists count them. The infrastructure keeps the list; nothing is
 * sent to an outside service.
 */
export interface CommonPasswords {
  /** Compared without case or surrounding spaces. */
  includes(password: string): boolean;
}

export const COMMON_PASSWORDS = Symbol('CommonPasswords');

/** As the lists and the check compare it. */
export const normalizePasswordForCheck = (password: string) => password.trim().toLowerCase();

/**
 * Refuses a password anyone would try first: one of the most common, or the account's own
 * username («501» → «5015015015» is fine, «inquilino.501» as its password is not). Length
 * is checked by the shared schema before this.
 */
export function assertAcceptablePassword(
  password: string,
  username: string,
  common: CommonPasswords,
): void {
  const normalized = normalizePasswordForCheck(password);
  if (common.includes(normalized) || normalized === username.trim().toLowerCase()) {
    throw new ValidationError('PASSWORD_TOO_COMMON', 'The password is among the most common');
  }
}
