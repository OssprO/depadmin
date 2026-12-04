import {
  type BuildingService,
  buildingServiceRequestSchema,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_NOTE_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  type NewUnitContactRequest,
  SERVICE_NOTES_MAX_LENGTH,
  type UnitContact,
  unitContactRequestSchema,
} from '@depadmin/shared';
import { PlusIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { useAddService, useAddUnitContact, useReviseService, useReviseUnitContact } from '../api';
import { formatPhone } from '../phone';
import { type EntryField, EntrySheet } from './EntrySheet';

const PHONE_FIELD = {
  name: 'phone',
  label: 'Teléfono',
  maxLength: 20,
  type: 'tel',
  hint: 'Los 10 dígitos, como 55 1234 5678.',
} as const;

const CONTACT_FIELDS: readonly EntryField<'name' | 'phone' | 'email' | 'note'>[] = [
  { name: 'name', label: 'Nombre', maxLength: CONTACT_NAME_MAX_LENGTH },
  PHONE_FIELD,
  { name: 'email', label: 'Correo (opcional)', maxLength: EMAIL_MAX_LENGTH, type: 'email' },
  {
    name: 'note',
    label: 'Quién es (opcional)',
    maxLength: CONTACT_NOTE_MAX_LENGTH,
    hint: 'Por ejemplo: dueña, inquilino, su hija.',
  },
];

const PRIVATE =
  'Solo la ven los dueños. El teléfono y el correo no salen de la app, ni en la bitácora.';

const contactForm = (contact?: UnitContact) => ({
  name: contact?.name ?? '',
  phone: contact ? formatPhone(contact.phone) : '',
  email: contact?.email ?? '',
  note: contact?.note ?? '',
});

/** «Agregar contacto» to a depto, as the shift administrator (phase 34). */
export function AddContactSheet({ unit }: { readonly unit: number }) {
  const add = useAddUnitContact();
  return (
    <EntrySheet
      trigger={
        <Button variant="outline" size="sm">
          <PlusIcon /> Agregar contacto <span className="sr-only">al depto {unit}</span>
        </Button>
      }
      title={`Contacto del depto ${unit}`}
      description={PRIVATE}
      fields={CONTACT_FIELDS}
      initial={contactForm()}
      schema={unitContactRequestSchema}
      save={(body) => add.mutateAsync({ ...body, unit: unit as NewUnitContactRequest['unit'] })}
      pending={add.isPending}
      error={add.error}
      reset={add.reset}
    />
  );
}

/** «Editar» a depto's contact. */
export function EditContactSheet({ contact }: { readonly contact: UnitContact }) {
  const revise = useReviseUnitContact();
  return (
    <EntrySheet
      trigger={
        <Button variant="ghost" size="sm">
          Editar <span className="sr-only">{contact.name}</span>
        </Button>
      }
      title={`Contacto del depto ${contact.unit}`}
      description={PRIVATE}
      fields={CONTACT_FIELDS}
      initial={contactForm(contact)}
      schema={unitContactRequestSchema}
      save={(body) => revise.mutateAsync({ id: contact.id, body })}
      pending={revise.isPending}
      error={revise.error}
      reset={revise.reset}
    />
  );
}

const SERVICE_FIELDS: readonly EntryField<'name' | 'contactName' | 'phone' | 'notes'>[] = [
  { name: 'name', label: 'Servicio', maxLength: CONTACT_NAME_MAX_LENGTH },
  { name: 'contactName', label: 'Contacto (opcional)', maxLength: CONTACT_NAME_MAX_LENGTH },
  { ...PHONE_FIELD, label: 'Teléfono (opcional)' },
  {
    name: 'notes',
    label: 'Notas (opcional)',
    maxLength: SERVICE_NOTES_MAX_LENGTH,
    multiline: true,
    hint: 'Horario, qué días viene, cuánto cobra.',
  },
];

const serviceForm = (service?: BuildingService) => ({
  name: service?.name ?? '',
  contactName: service?.contactName ?? '',
  phone: service?.phone ? formatPhone(service.phone) : '',
  notes: service?.notes ?? '',
});

const SERVICE_DESCRIPTION = 'Quién da el servicio y cómo localizarlo. Solo la ven los dueños.';

/** «Agregar servicio», as the shift administrator. */
export function AddServiceSheet() {
  const add = useAddService();
  return (
    <EntrySheet
      trigger={
        <Button variant="outline" size="sm">
          <PlusIcon /> Agregar servicio
        </Button>
      }
      title="Nuevo servicio"
      description={SERVICE_DESCRIPTION}
      fields={SERVICE_FIELDS}
      initial={serviceForm()}
      schema={buildingServiceRequestSchema}
      save={(body) => add.mutateAsync(body)}
      pending={add.isPending}
      error={add.error}
      reset={add.reset}
    />
  );
}

/** «Editar» a service. */
export function EditServiceSheet({ service }: { readonly service: BuildingService }) {
  const revise = useReviseService();
  return (
    <EntrySheet
      trigger={
        <Button variant="ghost" size="sm">
          Editar <span className="sr-only">{service.name}</span>
        </Button>
      }
      title={service.name}
      description={SERVICE_DESCRIPTION}
      fields={SERVICE_FIELDS}
      initial={serviceForm(service)}
      schema={buildingServiceRequestSchema}
      save={(body) => revise.mutateAsync({ id: service.id, body })}
      pending={revise.isPending}
      error={revise.error}
      reset={revise.reset}
    />
  );
}
