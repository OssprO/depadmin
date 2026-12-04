import { type AuditSubject, Redacted } from '../../../shared-kernel/index.js';
import type { BuildingService, UnitContact } from '../domain/index.js';

export const ContactAuditAction = {
  UNIT_CONTACT_ADDED: 'UNIT_CONTACT_ADDED',
  UNIT_CONTACT_REVISED: 'UNIT_CONTACT_REVISED',
  UNIT_CONTACT_REMOVED: 'UNIT_CONTACT_REMOVED',
  SERVICE_ADDED: 'SERVICE_ADDED',
  SERVICE_REVISED: 'SERVICE_REVISED',
  SERVICE_REMOVED: 'SERVICE_REMOVED',
} as const;

// Everyone reads the audit log, read-only users too, who do not see the agenda: phones and
// emails go there only as «changed» (phase 34), as passwords do.

/** A depto's contact in the audit log, e.g. «501 · Ana». */
export const UNIT_CONTACT_AUDIT: AuditSubject<UnitContact> = {
  entity: 'unit_contact',
  id: (contact) => contact.id,
  label: (contact) => `${contact.unit} · ${contact.name}`,
  snapshot: (contact) => ({
    unit: contact.unit.value,
    name: contact.name,
    phone: new Redacted(contact.phone.digits),
    email: new Redacted(contact.email),
    note: contact.note,
  }),
};

/** A service in the audit log, by its name. */
export const BUILDING_SERVICE_AUDIT: AuditSubject<BuildingService> = {
  entity: 'building_service',
  id: (service) => service.id,
  label: (service) => service.name,
  snapshot: (service) => ({
    name: service.name,
    contactName: service.contactName,
    phone: new Redacted(service.phone?.digits ?? null),
    // Free text, where another number or an address is easily written.
    notes: new Redacted(service.notes),
  }),
};
