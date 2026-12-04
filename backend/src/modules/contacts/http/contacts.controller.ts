import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  type BuildingService as ServiceValue,
  type BuildingServiceRequest,
  buildingServiceRequestSchema,
  type ContactParams,
  contactParamsSchema,
  type Directory as DirectoryValue,
  type NewUnitContactRequest,
  newUnitContactRequestSchema,
  type UnitContact as ContactValue,
  type UnitContactRequest,
  unitContactRequestSchema,
} from '@depadmin/shared';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, UnitNumber } from '../../../shared-kernel/index.js';
import {
  AddBuildingService,
  AddUnitContact,
  GetDirectory,
  RemoveBuildingService,
  RemoveUnitContact,
  ReviseBuildingService,
  ReviseUnitContact,
} from '../application/index.js';
import {
  type BuildingService,
  type BuildingServiceContent,
  PhoneNumber,
  type UnitContact,
  type UnitContactContent,
} from '../domain/index.js';

const toContact = (contact: UnitContact): ContactValue => ({
  id: contact.id,
  unit: contact.unit.value,
  name: contact.name,
  phone: contact.phone.digits,
  email: contact.email,
  note: contact.note,
});

const toService = (service: BuildingService): ServiceValue => ({
  id: service.id,
  name: service.name,
  contactName: service.contactName,
  phone: service.phone?.digits ?? null,
  notes: service.notes,
});

const contactContent = (body: UnitContactRequest): UnitContactContent => ({
  ...body,
  phone: PhoneNumber.parse(body.phone),
});

const serviceContent = (body: BuildingServiceRequest): BuildingServiceContent => ({
  ...body,
  phone: body.phone === null ? null : PhoneNumber.parse(body.phone),
});

/** The agenda (phase 34): the owners and the superadmin read it, the shift administrator edits it. */
@Controller('contacts')
export class ContactsController {
  constructor(
    private readonly getDirectory: GetDirectory,
    private readonly addUnitContact: AddUnitContact,
    private readonly reviseUnitContact: ReviseUnitContact,
    private readonly removeUnitContact: RemoveUnitContact,
    private readonly addBuildingService: AddBuildingService,
    private readonly reviseBuildingService: ReviseBuildingService,
    private readonly removeBuildingService: RemoveBuildingService,
  ) {}

  @Get()
  async directory(@CurrentActor() actor: Actor): Promise<DirectoryValue> {
    const { canEdit, units, services } = await this.getDirectory.execute(actor);
    return {
      canEdit,
      units: units.map(({ unit, contacts }) => ({
        unit: unit.value,
        contacts: contacts.map(toContact),
      })),
      services: services.map(toService),
    };
  }

  @Post('units')
  async addContact(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(newUnitContactRequestSchema)) body: NewUnitContactRequest,
  ): Promise<ContactValue> {
    const { unit, ...content } = body;
    return toContact(
      await this.addUnitContact.execute(actor, UnitNumber.of(unit), contactContent(content)),
    );
  }

  @Put('units/:id')
  async reviseContact(
    @CurrentActor() actor: Actor,
    @Param(new ZodValidationPipe(contactParamsSchema)) params: ContactParams,
    @Body(new ZodValidationPipe(unitContactRequestSchema)) body: UnitContactRequest,
  ): Promise<ContactValue> {
    return toContact(await this.reviseUnitContact.execute(actor, params.id, contactContent(body)));
  }

  @Delete('units/:id')
  @HttpCode(204)
  async removeContact(
    @CurrentActor() actor: Actor,
    @Param(new ZodValidationPipe(contactParamsSchema)) params: ContactParams,
  ): Promise<void> {
    await this.removeUnitContact.execute(actor, params.id);
  }

  @Post('services')
  async addService(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(buildingServiceRequestSchema)) body: BuildingServiceRequest,
  ): Promise<ServiceValue> {
    return toService(await this.addBuildingService.execute(actor, serviceContent(body)));
  }

  @Put('services/:id')
  async reviseService(
    @CurrentActor() actor: Actor,
    @Param(new ZodValidationPipe(contactParamsSchema)) params: ContactParams,
    @Body(new ZodValidationPipe(buildingServiceRequestSchema)) body: BuildingServiceRequest,
  ): Promise<ServiceValue> {
    return toService(
      await this.reviseBuildingService.execute(actor, params.id, serviceContent(body)),
    );
  }

  @Delete('services/:id')
  @HttpCode(204)
  async removeService(
    @CurrentActor() actor: Actor,
    @Param(new ZodValidationPipe(contactParamsSchema)) params: ContactParams,
  ): Promise<void> {
    await this.removeBuildingService.execute(actor, params.id);
  }
}
