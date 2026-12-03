import type {
  CurrentUser,
  TemporaryDelegation,
  TemporaryDelegationResponse,
} from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// A temporary delegation of the administration (phase 35, ADR-0045) on Inicio and Turnos.

const owner = (unit: number): CurrentUser => ({
  ...owner501,
  id: `a1b2c3d4-0000-4000-8000-000000000${unit}`,
  username: String(unit),
  unit,
});

const ID = '9b2d7c1e-4f3a-4e5b-8c6d-7e8f9a0b1c2d';
const cover = (overrides: Partial<TemporaryDelegation> = {}): TemporaryDelegation => ({
  id: ID,
  administratorUnit: 401,
  delegateUnit: 302,
  startsOn: '2026-12-05',
  endsOn: '2026-12-09',
  lastDay: '2027-01-31',
  coversFrom: null,
  state: 'PENDING',
  expiresAt: '2026-12-05T18:00:00.000Z',
  actions: { accept: false, reject: false, withdraw: false, end: false },
  ...overrides,
});
const view =
  (overrides: Partial<TemporaryDelegationResponse> = {}) =>
  () =>
    Response.json({
      today: '2026-12-03',
      current: null,
      canRequest: false,
      lastDay: null,
      candidates: [],
      ...overrides,
    } satisfies TemporaryDelegationResponse);

describe('a temporary delegation of the administration', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T18:00:00Z'));
  });
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('reaches the depto asked in «Pendientes», where it accepts', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(302)),
      'GET /api/shifts/temporary-delegation': view({
        current: cover({ actions: { accept: true, reject: true, withdraw: false, end: false } }),
      }),
      [`POST /api/shifts/temporary-delegations/${ID}/accept`]: () =>
        new Response(null, { status: 204 }),
    });
    renderApp('/');

    const pending = await screen.findByRole('region', { name: 'Pendientes' });
    expect(pending).toHaveTextContent(
      'Depto 401 te pide cubrir la administración del 5 de diciembre de 2026 al 9 de diciembre de 2026',
    );
    await userEvent.click(within(pending).getByRole('button', { name: 'Aceptar' }));

    await vi.waitFor(() =>
      expect(api.callsTo(`POST /api/shifts/temporary-delegations/${ID}/accept`)).toHaveLength(1),
    );
  });

  it('is asked by the administrator, who may then tell the depto by WhatsApp', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(401)),
      'GET /api/shifts/temporary-delegation': view({
        canRequest: true,
        lastDay: '2027-01-31',
        candidates: [301, 302],
      }),
      'POST /api/shifts/temporary-delegations': () => new Response(null, { status: 204 }),
    });
    renderApp('/shifts');

    await userEvent.click(await screen.findByRole('button', { name: 'Pedir que me cubran' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Enviar solicitud' }));
    expect(await within(sheet).findByText('Elige quién te cubre')).toBeInTheDocument();
    await userEvent.selectOptions(within(sheet).getByLabelText('Quién te cubre'), '302');
    await userEvent.click(within(sheet).getByLabelText('Hasta que la retome'));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Enviar solicitud' }));

    expect(await within(sheet).findByRole('status')).toHaveTextContent('Depto 302 la ve');
    expect(api.callsTo('POST /api/shifts/temporary-delegations')[0]?.body).toEqual({
      delegateUnit: 302,
      startsOn: '2026-12-03',
      endsOn: null,
    });
    const whatsApp = within(sheet).getByRole('link', { name: /Avisar por WhatsApp/ });
    expect(decodeURIComponent(whatsApp.getAttribute('href') ?? '')).toContain(
      'Hola, Depto 302: soy Depto 401. Te pedí en DepAdmin que cubras la administración desde el 3 de diciembre de 2026 hasta que la retome',
    );
  });

  it('says who covers and lets the administrator take it back', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(401)),
      'GET /api/shifts/temporary-delegation': view({
        current: cover({
          state: 'ACTIVE',
          endsOn: null,
          coversFrom: '2026-12-03',
          actions: { accept: false, reject: false, withdraw: false, end: true },
        }),
      }),
      [`POST /api/shifts/temporary-delegations/${ID}/end`]: () =>
        new Response(null, { status: 204 }),
    });
    renderApp('/shifts');

    const section = await screen.findByRole('region', { name: 'Cobertura temporal' });
    expect(section).toHaveTextContent(
      'Lo cubre Depto 302 hasta que Depto 401 la retome, a más tardar el 31 de enero de 2027.',
    );
    await userEvent.click(
      within(section).getByRole('button', { name: 'Retomar la administración' }),
    );

    await vi.waitFor(() =>
      expect(api.callsTo(`POST /api/shifts/temporary-delegations/${ID}/end`)).toHaveLength(1),
    );
  });
});
