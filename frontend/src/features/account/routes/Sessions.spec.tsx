import type { AccountSession } from '@depadmin/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, problem, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// Phase 33: where the account is signed in, in Mi cuenta.

const NOW = '2026-12-04T18:00:00.000Z';
const minutesAgo = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();

const LAPTOP: AccountSession = {
  id: '11111111-1111-4111-8111-111111111111',
  browser: 'Firefox',
  system: 'Linux',
  startedAt: '2026-12-03T16:20:00.000Z',
  lastActiveAt: minutesAgo(2),
  current: true,
};
const PHONE: AccountSession = {
  id: '22222222-2222-4222-8222-222222222222',
  browser: 'Chrome',
  system: 'Android',
  startedAt: '2026-11-28T01:05:00.000Z',
  lastActiveAt: minutesAgo(25),
  current: false,
};
const OLD: AccountSession = {
  id: '33333333-3333-4333-8333-333333333333',
  browser: null,
  system: null,
  startedAt: null,
  lastActiveAt: minutesAgo(3 * 24 * 60),
  current: false,
};

describe('the open sessions', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
  });
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('lists each device, marks this one, and never shows an address', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/account/sessions': () => Response.json([LAPTOP, PHONE, OLD]),
    });
    renderApp('/account');

    const card = await screen.findByRole('region', { name: 'Sesiones abiertas' });
    const rows = within(card).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Firefox en LinuxEste dispositivoInició: 3 dic, 10:20Última actividad: ahora',
      'Chrome en AndroidInició: 27 nov, 19:05Última actividad: hace 25 minCerrar',
      'Dispositivo desconocidoInició: sin registroÚltima actividad: hace 3 dCerrar',
    ]);
  });

  it('closes another session after asking', async () => {
    const user = userEvent.setup();
    let open = [LAPTOP, PHONE, OLD];
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/account/sessions': () => Response.json(open),
      [`DELETE /api/account/sessions/${PHONE.id}`]: () => {
        open = open.filter((s) => s.id !== PHONE.id);
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/account');

    const card = await screen.findByRole('region', { name: 'Sesiones abiertas' });
    const phone = within(card).getByText('Chrome en Android').closest('li')!;
    await user.click(within(phone as HTMLElement).getByRole('button', { name: 'Cerrar' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('¿Cerrar la sesión en Chrome en Android?');
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => expect(within(card).queryByText('Chrome en Android')).toBeNull());
    expect(api.callsTo(`DELETE /api/account/sessions/${PHONE.id}`)).toHaveLength(1);
    // Two left: «Cerrar las demás» shows only with more than one other.
    expect(within(card).queryByRole('button', { name: 'Cerrar las demás sesiones' })).toBeNull();
  });

  it('closes every other session from its button', async () => {
    const user = userEvent.setup();
    let open = [LAPTOP, PHONE, OLD];
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/account/sessions': () => Response.json(open),
      'POST /api/account/sessions/close-others': () => {
        open = [LAPTOP];
        return Response.json({ closed: 2 });
      },
    });
    renderApp('/account');

    const card = await screen.findByRole('region', { name: 'Sesiones abiertas' });
    await user.click(within(card).getByRole('button', { name: 'Cerrar las demás sesiones' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('¿Cerrar las otras 2 sesiones?');
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar las demás' }));

    await waitFor(() => expect(within(card).getAllByRole('listitem')).toHaveLength(1));
    expect(api.callsTo('POST /api/account/sessions/close-others')).toHaveLength(1);
  });

  it('says so when the session was already closed', async () => {
    const user = userEvent.setup();
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/account/sessions': () => Response.json([LAPTOP, PHONE]),
      [`DELETE /api/account/sessions/${PHONE.id}`]: () => problem(404, 'SESSION_NOT_FOUND'),
    });
    renderApp('/account');

    const card = await screen.findByRole('region', { name: 'Sesiones abiertas' });
    await user.click(within(card).getByRole('button', { name: 'Cerrar' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Cerrar sesión',
      }),
    );

    expect(await within(card).findByText('Esa sesión ya estaba cerrada.')).toBeInTheDocument();
  });
});
