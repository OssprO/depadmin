import { describe, expect, it } from 'vitest';
import {
  buildingServiceRequestSchema,
  newUnitContactRequestSchema,
  phoneDigits,
} from './contacts.js';

describe('phoneDigits', () => {
  it.each([
    ['55 1234 5678', '5512345678'],
    ['(81) 2222-3333', '8122223333'],
    ['+52 1 55 1234 5678', '5512345678'],
    ['525512345678', '5512345678'],
  ])('reads %s', (written, digits) => {
    expect(phoneDigits(written)).toBe(digits);
  });

  it.each(['', '1234', '+1 555 123 4567', 'cinco'])('refuses %s', (written) => {
    expect(phoneDigits(written)).toBeNull();
  });
});

describe('the agenda forms', () => {
  it('turns a depto contact into what the API stores', () => {
    expect(
      newUnitContactRequestSchema.parse({
        unit: 302,
        name: ' Ana ',
        phone: '55 1234 5678',
        email: ' Ana@Ejemplo.MX ',
        note: '',
      }),
    ).toEqual({ unit: 302, name: 'Ana', phone: '5512345678', email: 'ana@ejemplo.mx', note: null });
  });

  it('says what is wrong in Spanish', () => {
    const result = newUnitContactRequestSchema.safeParse({
      unit: 302,
      name: '',
      phone: '123',
      email: 'ana@',
      note: null,
    });
    expect(result.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ['name', 'Escribe su nombre'],
      ['phone', 'Escribe los 10 dígitos del teléfono'],
      ['email', 'Escribe un correo válido, como nombre@ejemplo.com'],
    ]);
  });

  it('lets a service wait for its phone', () => {
    expect(
      buildingServiceRequestSchema.parse({ name: 'Gas', contactName: '', phone: ' ', notes: '' }),
    ).toEqual({ name: 'Gas', contactName: null, phone: null, notes: null });
  });
});
