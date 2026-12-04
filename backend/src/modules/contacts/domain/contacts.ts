import { ConflictError, type UnitNumber, ValidationError } from '../../../shared-kernel/index.js';
import type { PhoneNumber } from './phone-number.js';

export const CONTACT_NAME_MAX_LENGTH = 80;
export const CONTACT_NOTE_MAX_LENGTH = 60;
export const SERVICE_NOTES_MAX_LENGTH = 500;
export const EMAIL_MAX_LENGTH = 254;
/** A depto gives a few: its owner, a tenant, a relative. */
export const MAX_CONTACTS_PER_UNIT = 5;

/** Something, an @, a domain with a dot: nobody writes to it from the app. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: string, max: number, code: string, what: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) {
    throw new ValidationError(code, `${what} has 1 to ${max} characters`);
  }
  return trimmed;
}

function optionalText(value: string | null, max: number, code: string, what: string) {
  return value === null || value.trim() === '' ? null : text(value, max, code, what);
}

function optionalEmail(address: string | null): string | null {
  const email = address?.trim().toLowerCase() || null;
  if (email !== null && (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email))) {
    throw new ValidationError('EMAIL_INVALID', `Invalid email "${address}"`);
  }
  return email;
}

/** What the agenda says of one of a depto's contacts. */
export interface UnitContactContent {
  readonly name: string;
  readonly phone: PhoneNumber;
  /** Only if they want to give it. */
  readonly email: string | null;
  /** Who they are to the depto: «Dueña», «Inquilino». */
  readonly note: string | null;
}

export interface UnitContactProps extends UnitContactContent {
  readonly id: string;
  readonly unit: UnitNumber;
}

const contactContent = (content: UnitContactContent): UnitContactContent => ({
  name: text(content.name, CONTACT_NAME_MAX_LENGTH, 'CONTACT_NAME_INVALID', 'A name'),
  phone: content.phone,
  email: optionalEmail(content.email),
  note: optionalText(content.note, CONTACT_NOTE_MAX_LENGTH, 'CONTACT_NOTE_INVALID', 'A note'),
});

/**
 * Someone a depto gave to be reached (phase 34): a datum of the depto, not of a user, so it
 * stays when the depto's accounts change. Its phone and email never leave the app.
 */
export class UnitContact {
  private constructor(private props: UnitContactProps) {}

  /** `existing` is how many the depto has already. */
  static add(
    id: string,
    unit: UnitNumber,
    content: UnitContactContent,
    existing: number,
  ): UnitContact {
    if (existing >= MAX_CONTACTS_PER_UNIT) {
      throw new ConflictError(
        'UNIT_CONTACTS_FULL',
        `Depto ${unit} has ${MAX_CONTACTS_PER_UNIT} contacts already`,
      );
    }
    return new UnitContact({ id, unit, ...contactContent(content) });
  }

  static restore(props: UnitContactProps): UnitContact {
    return new UnitContact(props);
  }

  /** Its depto stays: a contact of another depto is another contact. */
  revise(content: UnitContactContent): void {
    this.props = { ...this.props, ...contactContent(content) };
  }

  get id(): string {
    return this.props.id;
  }

  get unit(): UnitNumber {
    return this.props.unit;
  }

  get name(): string {
    return this.props.name;
  }

  get phone(): PhoneNumber {
    return this.props.phone;
  }

  get email(): string | null {
    return this.props.email;
  }

  get note(): string | null {
    return this.props.note;
  }
}

/** What the agenda says of a service the building hires. */
export interface BuildingServiceContent {
  /** «Limpieza», «Recolección de basura». */
  readonly name: string;
  readonly contactName: string | null;
  readonly phone: PhoneNumber | null;
  readonly notes: string | null;
}

export interface BuildingServiceProps extends BuildingServiceContent {
  readonly id: string;
}

const serviceContent = (content: BuildingServiceContent): BuildingServiceContent => ({
  name: text(content.name, CONTACT_NAME_MAX_LENGTH, 'SERVICE_NAME_INVALID', 'A service'),
  contactName: optionalText(
    content.contactName,
    CONTACT_NAME_MAX_LENGTH,
    'CONTACT_NAME_INVALID',
    'A name',
  ),
  phone: content.phone,
  notes: optionalText(content.notes, SERVICE_NOTES_MAX_LENGTH, 'SERVICE_NOTES_INVALID', 'Notes'),
});

/**
 * A service the building hires (phase 34): cleaning, garbage collection, the security
 * cameras, painting, the gates, and whatever is added. Only its name is required, so the
 * agenda can list one before anyone has its phone.
 */
export class BuildingService {
  private constructor(private props: BuildingServiceProps) {}

  static add(id: string, content: BuildingServiceContent): BuildingService {
    return new BuildingService({ id, ...serviceContent(content) });
  }

  static restore(props: BuildingServiceProps): BuildingService {
    return new BuildingService(props);
  }

  revise(content: BuildingServiceContent): void {
    this.props = { ...this.props, ...serviceContent(content) };
  }

  get id(): string {
    return this.props.id;
  }

  get name(): string {
    return this.props.name;
  }

  get contactName(): string | null {
    return this.props.contactName;
  }

  get phone(): PhoneNumber | null {
    return this.props.phone;
  }

  get notes(): string | null {
    return this.props.notes;
  }
}
