import { type BuildingService, MAX_CONTACTS_PER_UNIT, type UnitContact } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { directoryQueryOptions, useRemoveService, useRemoveUnitContact } from '../api';
import {
  AddContactSheet,
  AddServiceSheet,
  EditContactSheet,
  EditServiceSheet,
} from '../components/ContactSheets';
import { PhoneActions } from '../components/PhoneActions';
import { RemoveDialog } from '../components/RemoveDialog';

function ContactItem({ contact, canEdit }: { contact: UnitContact; canEdit: boolean }) {
  const remove = useRemoveUnitContact();
  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p>
          <span className="font-medium">{contact.name}</span>
          {contact.note && <span className="text-muted-foreground"> · {contact.note}</span>}
        </p>
        {canEdit && (
          <div className="flex gap-1">
            <EditContactSheet contact={contact} />
            <RemoveDialog
              id={contact.id}
              name={contact.name}
              title="¿Quitar el contacto?"
              remove={remove}
            />
          </div>
        )}
      </div>
      <PhoneActions phone={contact.phone} name={contact.name} />
      {contact.email && (
        <a className="self-start break-all underline" href={`mailto:${contact.email}`}>
          {contact.email}
        </a>
      )}
    </li>
  );
}

function ServiceItem({ service, canEdit }: { service: BuildingService; canEdit: boolean }) {
  const remove = useRemoveService();
  const who = service.contactName ?? service.name;
  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p>
          <span className="font-medium">{service.name}</span>
          {service.contactName && (
            <span className="text-muted-foreground"> · {service.contactName}</span>
          )}
        </p>
        {canEdit && (
          <div className="flex gap-1">
            <EditServiceSheet service={service} />
            <RemoveDialog
              id={service.id}
              name={service.name}
              title="¿Quitar el servicio?"
              remove={remove}
            />
          </div>
        )}
      </div>
      {service.phone ? (
        <PhoneActions phone={service.phone} name={who} />
      ) : (
        <p className="text-muted-foreground">Sin teléfono</p>
      )}
      {service.notes && (
        <p className="whitespace-pre-line text-muted-foreground">{service.notes}</p>
      )}
    </li>
  );
}

/**
 * The agenda (phase 34): the contacts each depto gave and the services the building hires,
 * each phone with «Llamar» and «WhatsApp». The owners and the superadmin read it; the shift
 * administrator edits it, audited without the phones. A read-only user never gets here.
 */
export function ContactsPage() {
  const directory = useQuery(directoryQueryOptions);
  const canEdit = directory.data?.canEdit ?? false;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-lg font-bold">Agenda</h1>
        <p className="text-muted-foreground">
          Solo la ven los dueños. Los teléfonos y correos no salen de la app.
          {canEdit ? ' Como administrador en turno, tú la mantienes al día.' : ''}
        </p>
      </div>
      {directory.isPending && <p className="text-muted-foreground">Cargando…</p>}
      {directory.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-muted-foreground">No se pudo cargar la agenda.</p>
          <Button variant="outline" size="sm" onClick={() => void directory.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {directory.isSuccess && (
        <>
          <section aria-labelledby="unit-contacts" className="flex flex-col gap-3">
            <h2 id="unit-contacts" className="font-heading font-semibold">
              Deptos
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {directory.data.units.map(({ unit, contacts }) => (
                <Card key={unit} role="region" aria-labelledby={`unit-${unit}`} size="sm">
                  <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <CardTitle>
                      <h3 id={`unit-${unit}`}>Depto {unit}</h3>
                    </CardTitle>
                    {canEdit && contacts.length < MAX_CONTACTS_PER_UNIT && (
                      <AddContactSheet unit={unit} />
                    )}
                  </CardHeader>
                  <CardContent>
                    {contacts.length === 0 ? (
                      <p className="text-muted-foreground">Sin contacto todavía.</p>
                    ) : (
                      <ul className="divide-y">
                        {contacts.map((contact) => (
                          <ContactItem key={contact.id} contact={contact} canEdit={canEdit} />
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
          <section aria-labelledby="services" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="services" className="font-heading font-semibold">
                Servicios
              </h2>
              {canEdit && <AddServiceSheet />}
            </div>
            <Card size="sm">
              <CardContent>
                {directory.data.services.length === 0 ? (
                  <p className="text-muted-foreground">No hay servicios en la agenda.</p>
                ) : (
                  <ul className="divide-y">
                    {directory.data.services.map((service) => (
                      <ServiceItem key={service.id} service={service} canEdit={canEdit} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
