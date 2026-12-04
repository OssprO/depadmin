import { z } from 'zod';
import { EMAIL_MAX_LENGTH } from './email.js';
import { unitNumberSchema } from './units.js';

// The agenda (phase 34): the contacts each depto gave and the services the building hires.
// The owners and the superadmin read it; the shift administrator edits it. Its phones and
// emails never leave the app: no PDF, no email, and only «changed» in the audit log.

export const CONTACT_NAME_MAX_LENGTH = 80;
export const CONTACT_NOTE_MAX_LENGTH = 60;
export const SERVICE_NOTES_MAX_LENGTH = 500;
export const MAX_CONTACTS_PER_UNIT = 5;

/** What people write between the digits: spaces, dashes, dots, parentheses. */
const SEPARATORS = /[\s\-.()]/g;

/**
 * A Mexican number as its 10 digits, written however: with separators and with the country
 * code (+52, and the old +521 of mobiles). `null` when it is not one.
 */
export function phoneDigits(written: string): string | null {
  const digits = written.trim().replace(SEPARATORS, '').replace(/^\+/, '');
  return /^(?:521?)?(\d{10})$/.exec(digits)?.[1] ?? null;
}

const phone = z.string().transform((written, context) => {
  const digits = phoneDigits(written);
  if (digits === null) {
    context.addIssue({ code: 'custom', message: 'Escribe los 10 dígitos del teléfono' });
    return z.NEVER;
  }
  return digits;
});

/** Optional text: empty is none. */
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .transform((value) => value || null)
    .nullable();

const name = (message: string) =>
  z
    .string()
    .trim()
    .min(1, message)
    .max(CONTACT_NAME_MAX_LENGTH, `Máximo ${CONTACT_NAME_MAX_LENGTH} caracteres`);

/** `PUT /api/contacts/units/:id`: a depto's contact as the administrator corrects it. */
export const unitContactRequestSchema = z.object({
  name: name('Escribe su nombre'),
  phone,
  /** Only if they want to give it. */
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(EMAIL_MAX_LENGTH, 'Ese correo es demasiado largo')
    .transform((value) => value || null)
    .pipe(z.email('Escribe un correo válido, como nombre@ejemplo.com').nullable())
    .nullable(),
  /** Who they are to the depto: «Dueña», «Inquilino». */
  note: optional(CONTACT_NOTE_MAX_LENGTH),
});
export type UnitContactRequest = z.infer<typeof unitContactRequestSchema>;

/** `POST /api/contacts/units`: a new contact, of a depto. */
export const newUnitContactRequestSchema = unitContactRequestSchema.extend({
  unit: unitNumberSchema,
});
export type NewUnitContactRequest = z.infer<typeof newUnitContactRequestSchema>;

/** `POST /api/contacts/services` and `PUT /api/contacts/services/:id`. */
export const buildingServiceRequestSchema = z.object({
  name: name('Escribe el servicio'),
  contactName: optional(CONTACT_NAME_MAX_LENGTH),
  /** It may wait until someone has it. */
  phone: z
    .string()
    .trim()
    .transform((value) => value || null)
    .pipe(phone.nullable())
    .nullable(),
  notes: optional(SERVICE_NOTES_MAX_LENGTH),
});
export type BuildingServiceRequest = z.infer<typeof buildingServiceRequestSchema>;

/** `/:id` of a contact or a service. */
export const contactParamsSchema = z.object({ id: z.uuid() });
export type ContactParams = z.infer<typeof contactParamsSchema>;

export const unitContactSchema = z.object({
  id: z.uuid(),
  unit: z.number().int(),
  name: z.string(),
  /** 10 digits. */
  phone: z.string(),
  email: z.string().nullable(),
  note: z.string().nullable(),
});
export type UnitContact = z.infer<typeof unitContactSchema>;

export const buildingServiceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  contactName: z.string().nullable(),
  /** 10 digits. */
  phone: z.string().nullable(),
  notes: z.string().nullable(),
});
export type BuildingService = z.infer<typeof buildingServiceSchema>;

/** `GET /api/contacts`: the whole agenda, for an owner or the superadmin. */
export const directorySchema = z.object({
  /** Whether the caller may edit it now: the shift administrator. */
  canEdit: z.boolean(),
  /** Every depto, 101 to 502, each with its contacts in the order they were added. */
  units: z.array(z.object({ unit: z.number().int(), contacts: z.array(unitContactSchema) })),
  /** By name. */
  services: z.array(buildingServiceSchema),
});
export type Directory = z.infer<typeof directorySchema>;
