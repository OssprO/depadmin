import { Module } from '@nestjs/common';
import {
  AddBuildingService,
  AddUnitContact,
  DirectoryEditors,
  GetDirectory,
  RemoveBuildingService,
  RemoveUnitContact,
  ReviseBuildingService,
  ReviseUnitContact,
} from './application/index.js';
import { BUILDING_SERVICE_REPOSITORY, UNIT_CONTACT_REPOSITORY } from './domain/index.js';
import { ContactsController } from './http/contacts.controller.js';
import {
  PrismaBuildingServiceRepository,
  PrismaUnitContactRepository,
} from './infrastructure/prisma-contact.repositories.js';

/**
 * The agenda (phase 34). It imports no module: who holds the shift comes from the global
 * `SHIFT_ROSTER`, and the deptos are the shared kernel's ten.
 */
@Module({
  controllers: [ContactsController],
  providers: [
    { provide: UNIT_CONTACT_REPOSITORY, useClass: PrismaUnitContactRepository },
    { provide: BUILDING_SERVICE_REPOSITORY, useClass: PrismaBuildingServiceRepository },
    DirectoryEditors,
    GetDirectory,
    AddUnitContact,
    ReviseUnitContact,
    RemoveUnitContact,
    AddBuildingService,
    ReviseBuildingService,
    RemoveBuildingService,
  ],
})
export class ContactsModule {}
