import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PaletteSchedule } from '@depadmin/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyPalette } from '@/lib/palette';
import { connectSession } from '@/lib/http';
import { fakeApi, problem, sessionFor, superadmin } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const december: PaletteSchedule = {
  id: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
  palette: 'navidad',
  from: '2026-12-01',
  to: '2026-12-31',
};

describe('palettes by date', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
    applyPalette(null);
  });

  it('puts today’s palette on every screen, the login’s too', async () => {
    fakeApi({
      'GET /api/appearance/palette': () =>
        Response.json({ palette: 'navidad', until: '2026-12-31' }),
    });
    renderApp('/login');

    await waitFor(() => expect(document.documentElement.dataset['palette']).toBe('navidad'));
    expect(document.documentElement.style.getPropertyValue('--palette-primary')).toBe('#9f1239');
  });

  it('lets the superadmin schedule a palette of the catalog and take it back', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T18:00:00Z') });
    let scheduled: PaletteSchedule[] = [december];
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/appearance/palette': () => Response.json({ palette: null, until: null }),
      'GET /api/appearance/palettes': () => Response.json(scheduled),
      'POST /api/appearance/palettes': ({ body }) => {
        const added = { id: '2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a', ...(body as object) };
        scheduled = [...scheduled, added as PaletteSchedule];
        return Response.json(added, { status: 201 });
      },
      [`DELETE /api/appearance/palettes/${december.id}`]: () => {
        scheduled = scheduled.filter((s) => s.id !== december.id);
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/admin/palettes');

    const list = await screen.findByRole('region', { name: 'Programadas' });
    expect(await within(list).findByText('Navidad')).toBeInTheDocument();
    expect(within(list).getByText('Hoy')).toBeInTheDocument();
    expect(
      within(list).getByText('Del 1 de diciembre de 2026 al 31 de diciembre de 2026'),
    ).toBeInTheDocument();

    const form = screen.getByRole('region', { name: 'Programar una paleta' });
    await userEvent.click(within(form).getByRole('button', { name: 'Programar' }));
    expect(within(form).getByText('Elige una paleta')).toBeInTheDocument();

    await userEvent.selectOptions(within(form).getByLabelText('Paleta'), 'Primavera');
    expect(within(form).getByRole('img', { name: 'Tema oscuro' })).toBeInTheDocument();
    await userEvent.clear(within(form).getByLabelText('Desde'));
    await userEvent.type(within(form).getByLabelText('Desde'), '2027-03-20');
    await userEvent.clear(within(form).getByLabelText('Hasta'));
    await userEvent.type(within(form).getByLabelText('Hasta'), '2027-03-01');
    await userEvent.click(within(form).getByRole('button', { name: 'Programar' }));
    expect(
      within(form).getByText('El último día no puede ser anterior al primero'),
    ).toBeInTheDocument();

    await userEvent.clear(within(form).getByLabelText('Hasta'));
    await userEvent.type(within(form).getByLabelText('Hasta'), '2027-04-30');
    await userEvent.click(within(form).getByRole('button', { name: 'Programar' }));
    await waitFor(() => expect(api.callsTo('POST /api/appearance/palettes')).toHaveLength(1));
    expect(api.callsTo('POST /api/appearance/palettes')[0]?.body).toEqual({
      palette: 'primavera',
      from: '2027-03-20',
      to: '2027-04-30',
    });
    expect(await within(list).findByText('Primavera')).toBeInTheDocument();

    await userEvent.click(within(list).getByRole('button', { name: 'Quitar Navidad' }));
    await waitFor(() => expect(within(list).queryByText('Navidad')).not.toBeInTheDocument());
  });

  it('says why the API refused a schedule', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/appearance/palette': () => Response.json({ palette: null, until: null }),
      'GET /api/appearance/palettes': () => Response.json([december]),
      'POST /api/appearance/palettes': () => problem(409, 'PALETTES_OVERLAP'),
    });
    renderApp('/admin/palettes');

    const form = await screen.findByRole('region', { name: 'Programar una paleta' });
    await userEvent.selectOptions(within(form).getByLabelText('Paleta'), 'Navidad');
    await userEvent.click(within(form).getByRole('button', { name: 'Programar' }));
    expect(
      await within(form).findByText(
        'Ya hay una paleta en algunos de esos días: quítala o elige otras fechas.',
      ),
    ).toBeInTheDocument();
  });
});
