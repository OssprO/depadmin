import type { UnitNumber } from '../../../shared-kernel/index.js';
import type { BuildingService, UnitContact } from './contacts.js';

export interface UnitContactRepository {
  /** Every depto's, by depto and then in the order they were added. */
  list(): Promise<UnitContact[]>;
  findById(id: string): Promise<UnitContact | null>;
  countOf(unit: UnitNumber): Promise<number>;
  add(contact: UnitContact): Promise<void>;
  save(contact: UnitContact): Promise<void>;
  remove(id: string): Promise<void>;
}

export const UNIT_CONTACT_REPOSITORY = Symbol('UnitContactRepository');

export interface BuildingServiceRepository {
  list(): Promise<BuildingService[]>;
  findById(id: string): Promise<BuildingService | null>;
  add(service: BuildingService): Promise<void>;
  save(service: BuildingService): Promise<void>;
  remove(id: string): Promise<void>;
}

export const BUILDING_SERVICE_REPOSITORY = Symbol('BuildingServiceRepository');
