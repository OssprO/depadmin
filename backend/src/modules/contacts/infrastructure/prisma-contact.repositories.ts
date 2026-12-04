import { Injectable } from '@nestjs/common';
import type {
  BuildingService as ServiceRow,
  UnitContact as ContactRow,
} from '../../../platform/prisma/generated/client.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import { UnitNumber } from '../../../shared-kernel/index.js';
import {
  BuildingService,
  type BuildingServiceRepository,
  PhoneNumber,
  UnitContact,
  type UnitContactRepository,
} from '../domain/index.js';

@Injectable()
export class PrismaUnitContactRepository implements UnitContactRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async list(): Promise<UnitContact[]> {
    const rows = await this.database.db.unitContact.findMany({
      orderBy: [{ unitNumber: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toContact);
  }

  async findById(id: string): Promise<UnitContact | null> {
    const row = await this.database.db.unitContact.findUnique({ where: { id } });
    return row && toContact(row);
  }

  countOf(unit: UnitNumber): Promise<number> {
    return this.database.db.unitContact.count({ where: { unitNumber: unit.value } });
  }

  async add(contact: UnitContact): Promise<void> {
    await this.database.db.unitContact.create({
      data: { id: contact.id, unitNumber: contact.unit.value, ...contactFields(contact) },
    });
  }

  async save(contact: UnitContact): Promise<void> {
    await this.database.db.unitContact.update({
      where: { id: contact.id },
      data: contactFields(contact),
    });
  }

  async remove(id: string): Promise<void> {
    await this.database.db.unitContact.delete({ where: { id } });
  }
}

@Injectable()
export class PrismaBuildingServiceRepository implements BuildingServiceRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async list(): Promise<BuildingService[]> {
    const rows = await this.database.db.buildingService.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toService);
  }

  async findById(id: string): Promise<BuildingService | null> {
    const row = await this.database.db.buildingService.findUnique({ where: { id } });
    return row && toService(row);
  }

  async add(service: BuildingService): Promise<void> {
    await this.database.db.buildingService.create({
      data: { id: service.id, ...serviceFields(service) },
    });
  }

  async save(service: BuildingService): Promise<void> {
    await this.database.db.buildingService.update({
      where: { id: service.id },
      data: serviceFields(service),
    });
  }

  async remove(id: string): Promise<void> {
    await this.database.db.buildingService.delete({ where: { id } });
  }
}

const contactFields = (contact: UnitContact) => ({
  name: contact.name,
  phone: contact.phone.digits,
  email: contact.email,
  note: contact.note,
});

const serviceFields = (service: BuildingService) => ({
  name: service.name,
  contactName: service.contactName,
  phone: service.phone?.digits ?? null,
  notes: service.notes,
});

function toContact(row: ContactRow): UnitContact {
  return UnitContact.restore({
    id: row.id,
    unit: UnitNumber.of(row.unitNumber),
    name: row.name,
    phone: PhoneNumber.parse(row.phone),
    email: row.email,
    note: row.note,
  });
}

function toService(row: ServiceRow): BuildingService {
  return BuildingService.restore({
    id: row.id,
    name: row.name,
    contactName: row.contactName,
    phone: row.phone === null ? null : PhoneNumber.parse(row.phone),
    notes: row.notes,
  });
}
