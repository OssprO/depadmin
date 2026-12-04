// In-memory adapters for the agenda's use case specs. Excluded from the build.
import type { UnitNumber } from '../../../shared-kernel/index.js';
import {
  BuildingService,
  type BuildingServiceRepository,
  UnitContact,
  type UnitContactRepository,
} from '../domain/index.js';

const copyContact = (contact: UnitContact) =>
  UnitContact.restore({
    id: contact.id,
    unit: contact.unit,
    name: contact.name,
    phone: contact.phone,
    email: contact.email,
    note: contact.note,
  });

const copyService = (service: BuildingService) =>
  BuildingService.restore({
    id: service.id,
    name: service.name,
    contactName: service.contactName,
    phone: service.phone,
    notes: service.notes,
  });

export class InMemoryUnitContactRepository implements UnitContactRepository {
  /** In the order they were added. */
  readonly rows = new Map<string, UnitContact>();

  list(): Promise<UnitContact[]> {
    return Promise.resolve(
      [...this.rows.values()].sort((a, b) => a.unit.value - b.unit.value).map(copyContact),
    );
  }

  findById(id: string): Promise<UnitContact | null> {
    const contact = this.rows.get(id);
    return Promise.resolve(contact ? copyContact(contact) : null);
  }

  countOf(unit: UnitNumber): Promise<number> {
    return Promise.resolve([...this.rows.values()].filter((row) => row.unit.equals(unit)).length);
  }

  add(contact: UnitContact): Promise<void> {
    this.rows.set(contact.id, copyContact(contact));
    return Promise.resolve();
  }

  save(contact: UnitContact): Promise<void> {
    this.rows.set(contact.id, copyContact(contact));
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.rows.delete(id);
    return Promise.resolve();
  }
}

export class InMemoryBuildingServiceRepository implements BuildingServiceRepository {
  readonly rows = new Map<string, BuildingService>();

  list(): Promise<BuildingService[]> {
    return Promise.resolve([...this.rows.values()].map(copyService));
  }

  findById(id: string): Promise<BuildingService | null> {
    const service = this.rows.get(id);
    return Promise.resolve(service ? copyService(service) : null);
  }

  add(service: BuildingService): Promise<void> {
    this.rows.set(service.id, copyService(service));
    return Promise.resolve();
  }

  save(service: BuildingService): Promise<void> {
    this.rows.set(service.id, copyService(service));
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.rows.delete(id);
    return Promise.resolve();
  }
}
