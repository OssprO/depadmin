import { describe, expect, it } from 'vitest';
import {
  changeEmailRequestSchema,
  completeRecoveryRequestSchema,
  userEmailRequestSchema,
  emailTopicsFor,
} from './email.js';

describe('email contracts', () => {
  it('stores addresses lowercase and without spaces around', () => {
    expect(changeEmailRequestSchema.parse({ email: '  Vecina.502@Ejemplo.MX ' }).email).toBe(
      'vecina.502@ejemplo.mx',
    );
  });

  it('refuses what is not an address', () => {
    for (const email of ['', 'vecina', 'vecina@', '@ejemplo.mx', 'vecina @ejemplo.mx']) {
      expect(changeEmailRequestSchema.safeParse({ email }).success, email).toBe(false);
    }
  });

  it('lets the superadmin remove an address with null', () => {
    expect(userEmailRequestSchema.parse({ email: null }).email).toBeNull();
  });

  it('asks a recovered password the same length as any other', () => {
    expect(
      completeRecoveryRequestSchema.safeParse({ token: 'x', newPassword: 'corta' }).success,
    ).toBe(false);
    expect(
      completeRecoveryRequestSchema.safeParse({ token: 'x', newPassword: 'la casa del 501' })
        .success,
    ).toBe(true);
  });
});

describe('emailTopicsFor (ADR-0035)', () => {
  it('offers each account only the optional emails that can reach it', () => {
    expect(emailTopicsFor({ role: 'OWNER', unit: 401 })).toEqual([
      'NOTICES',
      'PAYMENT_REMINDERS',
      'SHIFT_REMINDERS',
      'VOTES',
    ]);
    expect(emailTopicsFor({ role: 'READER', unit: 302 })).toEqual([
      'NOTICES',
      'PAYMENT_REMINDERS',
      'VOTES',
    ]);
    expect(emailTopicsFor({ role: 'READER', unit: null })).toEqual(['NOTICES', 'VOTES']);
    expect(emailTopicsFor({ role: 'SUPERADMIN', unit: null })).toEqual([
      'NOTICES',
      'SHIFT_REMINDERS',
      'VOTES',
    ]);
  });
});
