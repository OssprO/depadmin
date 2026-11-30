import type { AccountStatement, CurrentUser } from '@depadmin/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { historyOf } from '@/test/books';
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

const fee = (month: string, paid = 0): AccountStatement['lines'][number] => ({
  month,
  type: 'MAINTENANCE_FEE',
  amount: 70000,
  paid,
  outstanding: 70000 - paid,
  status: paid === 0 ? 'UNPAID' : paid < 70000 ? 'PARTIAL' : 'PAID',
});

const statementOf401 = (lines: AccountStatement['lines']): AccountStatement => ({
  unit: 401,
  outstanding: lines.reduce((total, line) => total + line.outstanding, 0),
  credit: 0,
  payments: [],
  lines,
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
      'GET /api/accounts/401': () =>
        Response.json(
          statementOf401([
            fee('2026-09', 70000),
            fee('2026-10'),
            fee('2026-11', 20000),
            fee('2026-12'),
          ]),
        ),
    });
    renderApp('/');

    const card = await screen.findByRole('region', { name: 'Tu depto' });
    const link = within(card).getByRole('link');
    expect(link).toHaveAttribute('href', '/accounts/401');
    expect(link).toHaveTextContent('Depto 401: $1,900.00 por pagar');
    expect(link).toHaveTextContent('De diciembre 2026: $700.00');
    expect(link).toHaveTextContent('De antes: $1,200.00');
  });

  it('shows nothing when the depto is paid up, and never asks for an account of none', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner(401)),
      'GET /api/accounts/401': () => Response.json(statementOf401([fee('2026-12', 70000)])),
    });
    const { unmount } = renderApp('/');
    expect(await screen.findByRole('heading', { name: /^Hola/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Tu depto' })).toBeNull());
    unmount();
    connectSession(null);

    const api = fakeApi({ 'POST /api/auth/refresh': sessionFor(superadmin) });
    renderApp('/');
    expect(await screen.findByRole('heading', { name: /^Hola/ })).toBeInTheDocument();
    expect(api.calls.some(({ route }) => route.startsWith('GET /api/accounts/'))).toBe(false);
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
