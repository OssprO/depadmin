import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  creationOf,
  NotFoundError,
  removalOf,
  SHIFT_ROSTER,
  type ShiftRoster,
  trackChanges,
  UNIT_OF_WORK,
  UnitNumber,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import {
  assertEditsDirectory,
  assertMayReadDirectory,
  BUILDING_SERVICE_REPOSITORY,
  BuildingService,
  type BuildingServiceContent,
  type BuildingServiceRepository,
  editsDirectory,
  UNIT_CONTACT_REPOSITORY,
  UnitContact,
  type UnitContactContent,
  type UnitContactRepository,
} from '../domain/index.js';
import { BUILDING_SERVICE_AUDIT, ContactAuditAction, UNIT_CONTACT_AUDIT } from './contact-audit.js';

/** The agenda as one account sees it. */
export interface Directory {
  /** Whether the caller may add, revise and remove now: the shift administrator. */
  readonly canEdit: boolean;
  /** Every depto, 101 to 502, with its contacts (none, if it gave none). */
  readonly units: readonly { readonly unit: UnitNumber; readonly contacts: UnitContact[] }[];
  /** By name. */
  readonly services: readonly BuildingService[];
}

/**
 * Asks who holds the shift today and checks the caller may edit the agenda: the shift
 * administrator, never the superadmin (phase 34).
 */
@Injectable()
export class DirectoryEditors {
  constructor(
    @Inject(SHIFT_ROSTER) private readonly roster: ShiftRoster,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async mayEdit(actor: Actor): Promise<boolean> {
    const today = this.clock.today();
    const responsibility = await this.roster.responsibilityFor(today.yearMonth);
    return editsDirectory({ actor, today, responsibility });
  }

  async assert(actor: Actor): Promise<void> {
    const today = this.clock.today();
    const responsibility = await this.roster.responsibilityFor(today.yearMonth);
    assertEditsDirectory({ actor, today, responsibility });
  }
}

/** The owners and the superadmin read the agenda; a read-only user, never. */
@Injectable()
export class GetDirectory {
  constructor(
    @Inject(UNIT_CONTACT_REPOSITORY) private readonly contacts: UnitContactRepository,
    @Inject(BUILDING_SERVICE_REPOSITORY) private readonly services: BuildingServiceRepository,
    private readonly editors: DirectoryEditors,
  ) {}

  async execute(actor: Actor): Promise<Directory> {
    assertMayReadDirectory(actor);
    const [contacts, services, canEdit] = await Promise.all([
      this.contacts.list(),
      this.services.list(),
      this.editors.mayEdit(actor),
    ]);
    return {
      canEdit,
      units: UnitNumber.all().map((unit) => ({
        unit,
        contacts: contacts.filter((contact) => contact.unit.equals(unit)),
      })),
      services: [...services].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    };
  }
}

/** The shift administrator adds a contact a depto gave, audited. */
@Injectable()
export class AddUnitContact {
  constructor(
    @Inject(UNIT_CONTACT_REPOSITORY) private readonly contacts: UnitContactRepository,
    private readonly editors: DirectoryEditors,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, unit: UnitNumber, content: UnitContactContent): Promise<UnitContact> {
    await this.editors.assert(actor);
    return this.unitOfWork.run(async () => {
      const existing = await this.contacts.countOf(unit);
      const contact = UnitContact.add(randomUUID(), unit, content, existing);
      await this.contacts.add(contact);
      await this.audit.record(
        actor,
        creationOf(UNIT_CONTACT_AUDIT, ContactAuditAction.UNIT_CONTACT_ADDED, contact),
      );
      return contact;
    });
  }
}

/** The shift administrator corrects one, audited. */
@Injectable()
export class ReviseUnitContact {
  constructor(
    @Inject(UNIT_CONTACT_REPOSITORY) private readonly contacts: UnitContactRepository,
    private readonly editors: DirectoryEditors,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, id: string, content: UnitContactContent): Promise<UnitContact> {
    await this.editors.assert(actor);
    return this.unitOfWork.run(async () => {
      const contact = await this.contacts.findById(id);
      if (!contact) throw contactNotFound(id);
      const tracked = trackChanges(UNIT_CONTACT_AUDIT, contact);
      contact.revise(content);
      await this.contacts.save(contact);
      await this.audit.record(actor, tracked.change(ContactAuditAction.UNIT_CONTACT_REVISED));
      return contact;
    });
  }
}

/** The shift administrator removes one; the audit log keeps its name, never its phone. */
@Injectable()
export class RemoveUnitContact {
  constructor(
    @Inject(UNIT_CONTACT_REPOSITORY) private readonly contacts: UnitContactRepository,
    private readonly editors: DirectoryEditors,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.editors.assert(actor);
    await this.unitOfWork.run(async () => {
      const contact = await this.contacts.findById(id);
      if (!contact) throw contactNotFound(id);
      await this.contacts.remove(id);
      await this.audit.record(
        actor,
        removalOf(UNIT_CONTACT_AUDIT, ContactAuditAction.UNIT_CONTACT_REMOVED, contact),
      );
    });
  }
}

/** The shift administrator adds a service the building hires, audited. */
@Injectable()
export class AddBuildingService {
  constructor(
    @Inject(BUILDING_SERVICE_REPOSITORY) private readonly services: BuildingServiceRepository,
    private readonly editors: DirectoryEditors,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, content: BuildingServiceContent): Promise<BuildingService> {
    await this.editors.assert(actor);
    const service = BuildingService.add(randomUUID(), content);
    return this.unitOfWork.run(async () => {
      await this.services.add(service);
      await this.audit.record(
        actor,
        creationOf(BUILDING_SERVICE_AUDIT, ContactAuditAction.SERVICE_ADDED, service),
      );
      return service;
    });
  }
}

/** The shift administrator updates one, audited. */
@Injectable()
export class ReviseBuildingService {
  constructor(
    @Inject(BUILDING_SERVICE_REPOSITORY) private readonly services: BuildingServiceRepository,
    private readonly editors: DirectoryEditors,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(
    actor: Actor,
    id: string,
    content: BuildingServiceContent,
  ): Promise<BuildingService> {
    await this.editors.assert(actor);
    return this.unitOfWork.run(async () => {
      const service = await this.services.findById(id);
      if (!service) throw serviceNotFound(id);
      const tracked = trackChanges(BUILDING_SERVICE_AUDIT, service);
      service.revise(content);
      await this.services.save(service);
      await this.audit.record(actor, tracked.change(ContactAuditAction.SERVICE_REVISED));
      return service;
    });
  }
}

/** The shift administrator removes one the building no longer hires, audited. */
@Injectable()
export class RemoveBuildingService {
  constructor(
    @Inject(BUILDING_SERVICE_REPOSITORY) private readonly services: BuildingServiceRepository,
    private readonly editors: DirectoryEditors,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.editors.assert(actor);
    await this.unitOfWork.run(async () => {
      const service = await this.services.findById(id);
      if (!service) throw serviceNotFound(id);
      await this.services.remove(id);
      await this.audit.record(
        actor,
        removalOf(BUILDING_SERVICE_AUDIT, ContactAuditAction.SERVICE_REMOVED, service),
      );
    });
  }
}

const contactNotFound = (id: string) =>
  new NotFoundError('CONTACT_NOT_FOUND', `Contact ${id} does not exist`);

const serviceNotFound = (id: string) =>
  new NotFoundError('SERVICE_NOT_FOUND', `Service ${id} does not exist`);
