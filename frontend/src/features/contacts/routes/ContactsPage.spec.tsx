import type { BuildingService, Directory, UnitContact } from '@depadmin/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, problem, sessionFor, superadmin, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// The agenda (phase 34).

const ANA: UnitContact = {
  id: '11111111-1111-4111-8111-111111111111',
  unit: 302,
  name: 'Ana Pérez',
  phone: '5512345678',
  email: 'ana@ejemplo.mx',
  note: 'Dueña',
};

const CLEANING: BuildingService = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Limpieza',
  contactName: 'Rosa',
  phone: '2221234567',
  notes: 'Martes y viernes',
};

const GATES: BuildingService = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Mantenimiento de portones',
  contactName: null,
  phone: null,
  notes: null,
};

const UNITS = [101, 102, 201, 202, 301, 302, 401, 402, 501, 502];

const directory = (canEdit: boolean, contacts: UnitContact[] = [ANA]): Directory => ({
  canEdit,
  units: UNITS.map((unit) => ({
    unit,
    contacts: contacts.filter((contact) => contact.unit === unit),
  })),
  services: [CLEANING, GATES],
});

const unitCard = async (unit: number) => screen.findByRole('region', { name: `Depto ${unit}` });

describe('ContactsPage', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('shows each depto and service, with a call and a WhatsApp for each phone', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/contacts': () => Response.json(directory(false)),
    });
    renderApp('/contacts');

    const card = await unitCard(302);
    expect(card).toHaveTextContent('Ana Pérez · Dueña');
    expect(card).toHaveTextContent('55 1234 5678');
    expect(within(card).getByRole('link', { name: 'Llamar a Ana Pérez' })).toHaveAttribute(
      'href',
      'tel:+525512345678',
    );
    expect(within(card).getByRole('link', { name: 'WhatsApp a Ana Pérez' })).toHaveAttribute(
      'href',
      'https://wa.me/525512345678',
    );
    expect(within(card).getByRole('link', { name: 'ana@ejemplo.mx' })).toHaveAttribute(
      'href',
      'mailto:ana@ejemplo.mx',
    );
    expect(await unitCard(101)).toHaveTextContent('Sin contacto todavía.');

    const services = screen.getByRole('region', { name: 'Servicios' });
    expect(services).toHaveTextContent('222 123 4567');
    expect(within(services).getByRole('link', { name: 'Llamar a Rosa' })).toBeInTheDocument();
    expect(services).toHaveTextContent('Mantenimiento de portonesSin teléfono');

    // Who is not the shift administrator only reads.
    expect(screen.queryByRole('button', { name: /Agregar|Editar|Quitar/ })).toBeNull();
  });

  it('lets the shift administrator add a contact to a depto', async () => {
    const user = userEvent.setup();
    let contacts = [ANA];
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/contacts': () => Response.json(directory(true, contacts)),
      'POST /api/contacts/units': ({ body }) => {
        const added = { ...(body as UnitContact), id: '44444444-4444-4444-8444-444444444444' };
        contacts = [...contacts, added];
        return Response.json(added, { status: 201 });
      },
    });
    renderApp('/contacts');

    await user.click(
      within(await unitCard(501)).getByRole('button', { name: 'Agregar contacto al depto 501' }),
    );
    const sheet = await screen.findByRole('dialog', { name: 'Contacto del depto 501' });
    await user.type(within(sheet).getByLabelText('Nombre'), 'Luis');
    await user.type(within(sheet).getByLabelText('Teléfono'), '123');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    expect(within(sheet).getByText('Escribe los 10 dígitos del teléfono')).toBeInTheDocument();
    expect(api.callsTo('POST /api/contacts/units')).toHaveLength(0);

    await user.clear(within(sheet).getByLabelText('Teléfono'));
    await user.type(within(sheet).getByLabelText('Teléfono'), '+52 (81) 2222-3333');
    await user.type(within(sheet).getByLabelText('Quién es (opcional)'), 'Inquilino');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsTo('POST /api/contacts/units')[0]?.body).toEqual({
      unit: 501,
      name: 'Luis',
      phone: '8122223333',
      email: null,
      note: 'Inquilino',
    });
    const card = await unitCard(501);
    await waitFor(() => expect(card).toHaveTextContent('Luis · Inquilino'));
    expect(card).toHaveTextContent('81 2222 3333');
  });

  it('lets the shift administrator correct and remove a service', async () => {
    const user = userEvent.setup();
    let services = [CLEANING, GATES];
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/contacts': () => Response.json({ ...directory(true), services }),
      [`PUT /api/contacts/services/${GATES.id}`]: ({ body }) => {
        services = [CLEANING, { ...GATES, ...(body as BuildingService) }];
        return Response.json(services[1]);
      },
      [`DELETE /api/contacts/services/${CLEANING.id}`]: () => {
        services = services.filter((service) => service.id !== CLEANING.id);
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/contacts');

    await user.click(
      await screen.findByRole('button', { name: 'Editar Mantenimiento de portones' }),
    );
    const sheet = await screen.findByRole('dialog', { name: 'Mantenimiento de portones' });
    await user.type(within(sheet).getByLabelText('Teléfono (opcional)'), '55 3333 4444');
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsTo(`PUT /api/contacts/services/${GATES.id}`)[0]?.body).toEqual({
      name: 'Mantenimiento de portones',
      contactName: null,
      phone: '5533334444',
      notes: null,
    });

    await user.click(screen.getByRole('button', { name: 'Quitar Limpieza' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('«Limpieza» sale de la agenda');
    await user.click(within(confirm).getByRole('button', { name: 'Sí, quitar' }));

    const list = screen.getByRole('region', { name: 'Servicios' });
    await waitFor(() => expect(list).not.toHaveTextContent('Limpieza'));
    expect(list).toHaveTextContent('55 3333 4444');
  });

  it('says why an edit was refused', async () => {
    const user = userEvent.setup();
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/contacts': () => Response.json(directory(true)),
      [`DELETE /api/contacts/units/${ANA.id}`]: () => problem(403, 'SHIFT_ADMIN_ONLY'),
    });
    renderApp('/contacts');

    await user.click(await screen.findByRole('button', { name: 'Quitar Ana Pérez' }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Sí, quitar' }));

    expect(
      await within(confirm).findByText(
        'Solo el depto que lleva la administración este mes puede hacer esto.',
      ),
    ).toBeInTheDocument();
  });

  it('is in the superadmin’s menu, read-only', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/contacts': () => Response.json(directory(false)),
    });
    renderApp('/more');

    expect(await screen.findByRole('link', { name: /Agenda/ })).toHaveAttribute(
      'href',
      '/contacts',
    );
  });

  it('is not in a read-only user’s menu', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(tenant302) });
    renderApp('/more');

    expect(await screen.findByRole('link', { name: /Parámetros/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Agenda/ })).toBeNull();
  });

  it('sends a read-only user who opens it home, without asking for it', async () => {
    const api = fakeApi({ 'POST /api/auth/refresh': sessionFor(tenant302) });
    const { router } = renderApp('/contacts');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(api.callsTo('GET /api/contacts')).toHaveLength(0);
  });
});
