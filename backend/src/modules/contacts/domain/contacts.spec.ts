import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { FakeShiftRoster } from '../../../../test/support/shift-roster.js';
import {
  type Actor,
  type GovernRequest,
  LocalDate,
  UnitNumber,
} from '../../../shared-kernel/index.js';
import {
  assertEditsDirectory,
  assertMayReadDirectory,
  BuildingService,
  editsDirectory,
  MAX_CONTACTS_PER_UNIT,
  mayReadDirectory,
  PhoneNumber,
  UnitContact,
  type UnitContactContent,
} from './index.js';

const ana: UnitContactContent = {
  name: '  Ana Pérez ',
  phone: PhoneNumber.parse('55 1234 5678'),
  email: ' Ana@Ejemplo.MX ',
  note: 'Dueña',
};

describe('PhoneNumber', () => {
  it.each([
    ['5512345678', '5512345678'],
    ['55 1234 5678', '5512345678'],
    ['(55) 1234-5678', '5512345678'],
    ['55.1234.5678', '5512345678'],
    ['+52 55 1234 5678', '5512345678'],
    ['525512345678', '5512345678'],
    ['+52 1 55 1234 5678', '5512345678'],
    ['5212345678', '5212345678'],
  ])('reads %s as its ten digits', (written, digits) => {
    expect(String(PhoneNumber.parse(written))).toBe(digits);
  });

  it.each(['', '1234567', '55 1234 567', '+1 555 123 4567', '55-1234-56789', 'cinco'])(
    'refuses %s',
    (written) => {
      expect(() => PhoneNumber.parse(written)).toThrow(withCode('PHONE_INVALID'));
    },
  );
});

describe('UnitContact', () => {
  it('keeps the name and note trimmed and the email lowercase', () => {
    const contact = UnitContact.add('c1', UnitNumber.of(501), ana, 0);

    expect(contact).toMatchObject({
      id: 'c1',
      unit: UnitNumber.of(501),
      name: 'Ana Pérez',
      email: 'ana@ejemplo.mx',
      note: 'Dueña',
    });
    expect(contact.phone.digits).toBe('5512345678');
  });

  it('takes an empty email or note as none', () => {
    const contact = UnitContact.add('c1', UnitNumber.of(501), { ...ana, email: ' ', note: '' }, 0);

    expect(contact.email).toBeNull();
    expect(contact.note).toBeNull();
  });

  it('refuses a contact without a name, a wrong email or a long note', () => {
    const unit = UnitNumber.of(501);
    expect(() => UnitContact.add('c', unit, { ...ana, name: ' ' }, 0)).toThrow(
      withCode('CONTACT_NAME_INVALID'),
    );
    expect(() => UnitContact.add('c', unit, { ...ana, email: 'ana@' }, 0)).toThrow(
      withCode('EMAIL_INVALID'),
    );
    expect(() => UnitContact.add('c', unit, { ...ana, note: 'x'.repeat(61) }, 0)).toThrow(
      withCode('CONTACT_NOTE_INVALID'),
    );
  });

  it(`stops at ${MAX_CONTACTS_PER_UNIT} per depto`, () => {
    expect(() => UnitContact.add('c', UnitNumber.of(501), ana, MAX_CONTACTS_PER_UNIT)).toThrow(
      withCode('UNIT_CONTACTS_FULL'),
    );
  });

  it('is revised in place, staying in its depto', () => {
    const contact = UnitContact.add('c1', UnitNumber.of(501), ana, 0);
    contact.revise({ ...ana, name: 'Ana P.', phone: PhoneNumber.parse('5598765432') });

    expect(contact).toMatchObject({ id: 'c1', unit: UnitNumber.of(501), name: 'Ana P.' });
    expect(contact.phone.digits).toBe('5598765432');
  });
});

describe('BuildingService', () => {
  it('needs only its name', () => {
    const service = BuildingService.add('s1', {
      name: ' Limpieza ',
      contactName: ' ',
      phone: null,
      notes: null,
    });

    expect(service).toMatchObject({ name: 'Limpieza', contactName: null, phone: null });
  });

  it('is revised in place', () => {
    const service = BuildingService.add('s1', {
      name: 'Limpieza',
      contactName: null,
      phone: null,
      notes: null,
    });
    service.revise({
      name: 'Limpieza',
      contactName: 'Rosa',
      phone: PhoneNumber.parse('5511112222'),
      notes: 'Viene martes y viernes',
    });

    expect(service).toMatchObject({ contactName: 'Rosa', notes: 'Viene martes y viernes' });
    expect(service.phone?.digits).toBe('5511112222');
  });

  it('refuses a service without a name or with notes too long', () => {
    const empty = { contactName: null, phone: null, notes: null };
    expect(() => BuildingService.add('s', { ...empty, name: '' })).toThrow(
      withCode('SERVICE_NAME_INVALID'),
    );
    expect(() =>
      BuildingService.add('s', { ...empty, name: 'Gas', notes: 'x'.repeat(501) }),
    ).toThrow(withCode('SERVICE_NOTES_INVALID'));
  });
});

describe('who reads and who edits the agenda (phase 34)', () => {
  const today = LocalDate.parse('2026-12-10');
  const superadmin: Actor = { role: 'SUPERADMIN', userId: 'admin' };
  const o401: Actor = { role: 'OWNER', userId: 'u401', unit: UnitNumber.of(401) };
  const o501: Actor = { role: 'OWNER', userId: 'u501', unit: UnitNumber.of(501) };
  const tenant: Actor = { role: 'READER', userId: 'tenant', unit: UnitNumber.of(401) };
  const responsibility = () => new FakeShiftRoster({ '2026-12': [401] }).responsibilityFor();

  it('lets the owners and the superadmin read it, never a read-only user', () => {
    expect([superadmin, o401, o501, tenant].map(mayReadDirectory)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(() => assertMayReadDirectory(tenant)).toThrow(withCode('OWNERS_ONLY'));
    expect(() => assertMayReadDirectory(o501)).not.toThrow();
  });

  it('lets only the shift administrator edit it', async () => {
    const shift = await responsibility();
    const [admin, other, auxiliary, reader] = [o401, o501, superadmin, tenant].map((actor) => ({
      actor,
      today,
      responsibility: shift,
    })) as [GovernRequest, GovernRequest, GovernRequest, GovernRequest];

    expect([admin, other, auxiliary, reader].map((request) => editsDirectory(request))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(() => assertEditsDirectory(admin)).not.toThrow();
    expect(() => assertEditsDirectory(other)).toThrow(withCode('SHIFT_ADMIN_ONLY'));
    expect(() => assertEditsDirectory(auxiliary)).toThrow(withCode('SHIFT_ADMIN_ONLY'));
    expect(() => assertEditsDirectory(reader)).toThrow(withCode('READ_ONLY'));
  });

  it('lets whoever covers the administrator edit it those days (ADR-0045)', async () => {
    const covering = {
      ...(await responsibility()),
      coveredBy: (unit: UnitNumber) => (unit.value === 501 ? UnitNumber.of(401) : null),
    };

    expect(editsDirectory({ actor: o501, today, responsibility: covering })).toBe(true);
  });
});
