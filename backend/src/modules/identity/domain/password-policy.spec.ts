import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { assertAcceptablePassword, type CommonPasswords } from './password-policy.js';

const common: CommonPasswords = { includes: (password) => password === '1234567890' };

describe('assertAcceptablePassword (phase 43)', () => {
  it('refuses a common password, whatever its case and spaces', () => {
    expect(() => assertAcceptablePassword(' 1234567890 ', '501', common)).toThrow(
      withCode('PASSWORD_TOO_COMMON'),
    );
  });

  it('refuses the account’s own username as its password', () => {
    expect(() => assertAcceptablePassword('Inquilino.501', 'inquilino.501', common)).toThrow(
      withCode('PASSWORD_TOO_COMMON'),
    );
  });

  it('accepts a password of its own', () => {
    expect(() =>
      assertAcceptablePassword('la casa del 501 de la esquina', '501', common),
    ).not.toThrow();
  });
});
