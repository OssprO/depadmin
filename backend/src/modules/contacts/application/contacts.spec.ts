import { beforeEach, describe, expect, it } from 'vitest';
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { FakeShiftRoster } from '../../../../test/support/shift-roster.js';
import { type Actor, UnitNumber } from '../../../shared-kernel/index.js';
import { PhoneNumber, type UnitContactContent } from '../domain/index.js';
import {
  AddBuildingService,
  AddUnitContact,
  DirectoryEditors,
  GetDirectory,
  RemoveBuildingService,
  RemoveUnitContact,
  ReviseBuildingService,
  ReviseUnitContact,
} from './contacts.js';
import { InMemoryBuildingServiceRepository, InMemoryUnitContactRepository } from './testing.js';

describe('the agenda (phase 34)', () => {
  let contacts: InMemoryUnitContactRepository;
  let services: InMemoryBuildingServiceRepository;
  let audit: RecordingAuditTrail;
  let get: GetDirectory;
  let addContact: AddUnitContact;
  let reviseContact: ReviseUnitContact;
  let removeContact: RemoveUnitContact;
  let addService: AddBuildingService;
  let reviseService: ReviseBuildingService;
  let removeService: RemoveBuildingService;

  const superadmin: Actor = { role: 'SUPERADMIN', userId: 'admin' };
  // December is 401's.
  const o401: Actor = { role: 'OWNER', userId: 'u401', unit: UnitNumber.of(401) };
  const o501: Actor = { role: 'OWNER', userId: 'u501', unit: UnitNumber.of(501) };
  const tenant: Actor = { role: 'READER', userId: 'tenant', unit: UnitNumber.of(401) };

  const ana: UnitContactContent = {
    name: 'Ana Pérez',
    phone: PhoneNumber.parse('55 1234 5678'),
    email: 'ana@ejemplo.mx',
    note: 'Dueña',
  };
  const cleaning = {
    name: 'Limpieza',
    contactName: 'Rosa',
    phone: PhoneNumber.parse('5511112222'),
    notes: 'Martes y viernes',
  };

  beforeEach(() => {
    const clock = FixedClock.on('2026-12-10');
    const unitOfWork = new FakeUnitOfWork();
    contacts = new InMemoryUnitContactRepository();
    services = new InMemoryBuildingServiceRepository();
    audit = new RecordingAuditTrail(unitOfWork);
    const editors = new DirectoryEditors(new FakeShiftRoster({ '2026-12': [401] }), clock);
    get = new GetDirectory(contacts, services, editors);
    addContact = new AddUnitContact(contacts, editors, unitOfWork, audit);
    reviseContact = new ReviseUnitContact(contacts, editors, unitOfWork, audit);
    removeContact = new RemoveUnitContact(contacts, editors, unitOfWork, audit);
    addService = new AddBuildingService(services, editors, unitOfWork, audit);
    reviseService = new ReviseBuildingService(services, editors, unitOfWork, audit);
    removeService = new RemoveBuildingService(services, editors, unitOfWork, audit);
  });

  describe('GetDirectory', () => {
    it('lists every depto with its contacts, and the services by name', async () => {
      await addContact.execute(o401, UnitNumber.of(302), ana);
      await addContact.execute(o401, UnitNumber.of(302), { ...ana, name: 'Luis', note: null });
      await addService.execute(o401, { ...cleaning, name: 'Recolección de basura' });
      await addService.execute(o401, { ...cleaning, name: 'Cámaras de seguridad' });

      const directory = await get.execute(o501);

      expect(directory.canEdit).toBe(false);
      expect(directory.units.map(({ unit }) => unit.value)).toEqual([
        101, 102, 201, 202, 301, 302, 401, 402, 501, 502,
      ]);
      expect(directory.units[5]?.contacts.map((contact) => contact.name)).toEqual([
        'Ana Pérez',
        'Luis',
      ]);
      expect(directory.services.map((service) => service.name)).toEqual([
        'Cámaras de seguridad',
        'Recolección de basura',
      ]);
    });

    it('tells the shift administrator they may edit it, and the superadmin they may not', async () => {
      expect((await get.execute(o401)).canEdit).toBe(true);
      expect((await get.execute(superadmin)).canEdit).toBe(false);
    });

    it('is closed to a read-only user', async () => {
      await expect(get.execute(tenant)).rejects.toThrow(withCode('OWNERS_ONLY'));
    });
  });

  describe("a depto's contacts", () => {
    it('are added by the shift administrator, audited without the phone or the email', async () => {
      const contact = await addContact.execute(o401, UnitNumber.of(302), ana);

      expect(contacts.rows.get(contact.id)).toMatchObject({ name: 'Ana Pérez' });
      expect(audit.entries).toEqual([
        {
          actor: o401,
          change: {
            action: 'UNIT_CONTACT_ADDED',
            entity: 'unit_contact',
            entityId: contact.id,
            entityLabel: '302 · Ana Pérez',
            changes: [
              { field: 'unit', before: null, after: 302 },
              { field: 'name', before: null, after: 'Ana Pérez' },
              { field: 'phone', redacted: true },
              { field: 'email', redacted: true },
              { field: 'note', before: null, after: 'Dueña' },
            ],
          },
        },
      ]);
      expect(JSON.stringify(audit.entries)).not.toMatch(/5512345678|ana@ejemplo/);
    });

    it('are revised, the change audited', async () => {
      const { id } = await addContact.execute(o401, UnitNumber.of(302), ana);
      await reviseContact.execute(o401, id, { ...ana, phone: PhoneNumber.parse('5599990000') });

      expect(contacts.rows.get(id)?.phone.digits).toBe('5599990000');
      expect(audit.entries[1]?.change).toMatchObject({
        action: 'UNIT_CONTACT_REVISED',
        changes: [{ field: 'phone', redacted: true }],
      });
    });

    it('are removed, the log keeping who it was', async () => {
      const { id } = await addContact.execute(o401, UnitNumber.of(302), ana);
      await removeContact.execute(o401, id);

      expect(contacts.rows.size).toBe(0);
      expect(audit.entries[1]?.change).toMatchObject({
        action: 'UNIT_CONTACT_REMOVED',
        entityLabel: '302 · Ana Pérez',
      });
    });

    it('answer CONTACT_NOT_FOUND for one that does not exist', async () => {
      await expect(reviseContact.execute(o401, 'nope', ana)).rejects.toThrow(
        withCode('CONTACT_NOT_FOUND'),
      );
      await expect(removeContact.execute(o401, 'nope')).rejects.toThrow(
        withCode('CONTACT_NOT_FOUND'),
      );
    });

    it('stop at five per depto', async () => {
      for (let i = 0; i < 5; i++) await addContact.execute(o401, UnitNumber.of(302), ana);

      await expect(addContact.execute(o401, UnitNumber.of(302), ana)).rejects.toThrow(
        withCode('UNIT_CONTACTS_FULL'),
      );
    });
  });

  describe('the services', () => {
    it('are added, revised and removed by the shift administrator, each audited', async () => {
      const { id } = await addService.execute(o401, cleaning);
      await reviseService.execute(o401, id, { ...cleaning, contactName: 'Rosa María' });
      await removeService.execute(o401, id);

      expect(services.rows.size).toBe(0);
      expect(audit.entries.map(({ change }) => change.action)).toEqual([
        'SERVICE_ADDED',
        'SERVICE_REVISED',
        'SERVICE_REMOVED',
      ]);
      expect(audit.entries[0]?.change.changes).toEqual([
        { field: 'name', before: null, after: 'Limpieza' },
        { field: 'contactName', before: null, after: 'Rosa' },
        { field: 'phone', redacted: true },
        { field: 'notes', redacted: true },
      ]);
      expect(audit.entries[1]?.change.changes).toEqual([
        { field: 'contactName', before: 'Rosa', after: 'Rosa María' },
      ]);
    });

    it('answer SERVICE_NOT_FOUND for one that does not exist', async () => {
      await expect(reviseService.execute(o401, 'nope', cleaning)).rejects.toThrow(
        withCode('SERVICE_NOT_FOUND'),
      );
      await expect(removeService.execute(o401, 'nope')).rejects.toThrow(
        withCode('SERVICE_NOT_FOUND'),
      );
    });
  });

  describe('who edits', () => {
    it('refuses an owner without the shift, the superadmin and a reader, recording nothing', async () => {
      const { id } = await addContact.execute(o401, UnitNumber.of(302), ana);
      const { id: serviceId } = await addService.execute(o401, cleaning);
      audit.entries.length = 0;

      for (const [actor, code] of [
        [o501, 'SHIFT_ADMIN_ONLY'],
        [superadmin, 'SHIFT_ADMIN_ONLY'],
        [tenant, 'READ_ONLY'],
      ] as const) {
        await expect(addContact.execute(actor, UnitNumber.of(302), ana)).rejects.toThrow(
          withCode(code),
        );
        await expect(reviseContact.execute(actor, id, ana)).rejects.toThrow(withCode(code));
        await expect(removeContact.execute(actor, id)).rejects.toThrow(withCode(code));
        await expect(addService.execute(actor, cleaning)).rejects.toThrow(withCode(code));
        await expect(reviseService.execute(actor, serviceId, cleaning)).rejects.toThrow(
          withCode(code),
        );
        await expect(removeService.execute(actor, serviceId)).rejects.toThrow(withCode(code));
      }
      expect(audit.entries).toEqual([]);
    });
  });
});
