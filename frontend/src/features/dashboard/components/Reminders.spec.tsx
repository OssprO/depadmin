import type { CurrentUser, Dashboard } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { historyOf } from '@/test/books';
import { dashboardOf } from '@/test/dashboard';
import { fakeApi, owner501, sessionFor, superadmin } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';
import { currentShift, shiftMonth } from '@/test/shifts';

// The app's side of the reminders (ADR-0035): what goes by email shows on the home too.

const owner = (unit: number): CurrentUser => ({
  ...owner501,
  id: `a1b2c3d4-0000-4000-8000-000000000${unit}`,
  username: String(unit),
  unit,
});

type MyUnit = Extract<NonNullable<Dashboard['myUnit']>, { ok: true }>['data'];

/** 401's widget: it owes $1,900, of which December's $700; its shift is the current one. */
const myUnit = (changes: Partial<MyUnit> = {}): Dashboard => ({
  ...dashboardOf({ today: '2026-12-02', month: '2026-12' }),
  myUnit: {
    ok: true,
    data: {
      unit: 401,
      outstanding: 190000,
      thisMonth: 70000,
      earlier: 120000,
      nextShift: { start: '2026-12', end: '2027-01', current: true },
      payments: [
        { month: '2026-09', fee: 'ON_TIME' },
        { month: '2026-10', fee: 'LATE' },
        { month: '2026-11', fee: 'OWED' },
        { month: '2026-12', fee: 'OWED' },
      ],
      ...changes,
    },
  },
});

describe('the reminders on the home', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T18:00:00Z'));
  });
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows what the depto has to pay, this month and from before', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(401)),
      'GET /api/months': () => Response.json(historyOf()),
      'GET /api/dashboard': () => Response.json(myUnit()),
    });
    renderApp('/');

    const card = await screen.findByRole('region', { name: 'Tu depto' });
    const link = within(card).getByRole('link');
    expect(link).toHaveAttribute('href', '/accounts/401');
    expect(link).toHaveTextContent('Depto 401: $1,900.00 por pagar');
    expect(link).toHaveTextContent('De diciembre 2026: $700.00');
    expect(link).toHaveTextContent('De antes: $1,200.00');
    // Phase 41: its shift, and how it paid each month, in words.
    expect(card).toHaveTextContent('Tu turno es el actual: diciembre 2026 y enero 2027.');
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((month) => month.getAttribute('aria-label')),
    ).toEqual([
      'septiembre 2026: a tiempo',
      'octubre 2026: tarde',
      'noviembre 2026: pendiente',
      'diciembre 2026: pendiente',
    ]);
  });

  it('says when the depto owes nothing, and shows no depto to an account of none', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(401)),
      'GET /api/dashboard': () =>
        Response.json(myUnit({ outstanding: 0, thisMonth: 0, earlier: 0, payments: [] })),
    });
    const { unmount } = renderApp('/');
    const card = await screen.findByRole('region', { name: 'Tu depto' });
    expect(card).toHaveTextContent('Al corriente: no debe nada.');
    unmount();
    connectSession(null);

    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/dashboard': () => Response.json(dashboardOf({ audience: 'SUPERADMIN' })),
    });
    renderApp('/');
    expect(await screen.findByRole('region', { name: 'Cobranza' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tu depto' })).toBeNull();
  });

  it('tells the depto that takes the next shift', async () => {
    vi.setSystemTime(new Date('2026-11-26T18:00:00Z'));
    const shift = currentShift({
      today: '2026-11-26',
      current: shiftMonth('2026-11'),
      next: shiftMonth('2026-12'),
    });
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(401)),
      'GET /api/shifts/current': () => Response.json(shift),
    });
    renderApp('/');

    expect(await screen.findByText('Tu turno empieza el 1 de diciembre.')).toBeInTheDocument();
  });

  it('asks the outgoing depto to choose who covers an inactive one', async () => {
    vi.setSystemTime(new Date('2026-11-26T18:00:00Z'));
    const shift = currentShift({
      today: '2026-11-26',
      current: shiftMonth('2026-11'),
      next: shiftMonth('2026-12', {
        scheduledUnitActive: false,
        responsibleUnits: [],
        canDelegate: true,
      }),
    });
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(502)),
      'GET /api/shifts/current': () => Response.json(shift),
    });
    renderApp('/');

    const tasks = await screen.findByRole('region', { name: 'Pendientes' });
    expect(within(tasks).getByRole('link')).toHaveTextContent(
      'Elegir quién cubre dic 2026 – ene 2027',
    );
    expect(within(tasks).getByRole('link')).toHaveAttribute('href', '/shifts');
    expect(
      screen.getByText(
        'Depto 401 está inactivo: elige quién cubre dic 2026 – ene 2027 durante tu entrega.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Tu turno empieza/)).toBeNull();
  });
});
