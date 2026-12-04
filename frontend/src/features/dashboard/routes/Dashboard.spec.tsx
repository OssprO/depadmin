import type { CurrentUser, Dashboard } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { historyOf, octoberReport } from '@/test/books';
import { dashboardOf } from '@/test/dashboard';
import { fakeApi, owner501, sessionFor, superadmin, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';
import { currentShift } from '@/test/shifts';

// The home's widgets (phase 41), on 2 November 2026.

const owner502: CurrentUser = {
  ...owner501,
  id: 'a1b2c3d4-0000-4000-8000-000000000502',
  username: '502',
  unit: 502,
};

const november = octoberReport({
  month: '2026-11',
  status: 'NOT_OPENED',
  balances: null,
  movements: [],
  canWrite: false,
  garbageWeeks: [],
});

function home(user: CurrentUser, dashboard: Dashboard) {
  const api = fakeApi({
    'POST /api/auth/refresh': sessionFor(user),
    'GET /api/months': () => Response.json(historyOf()),
    'GET /api/months/2026-11': () => Response.json(november),
    'GET /api/shifts/current': () => Response.json(currentShift()),
    'GET /api/dashboard': () => Response.json(dashboard),
  });
  renderApp('/');
  return api;
}

/** The cards in the order the home shows them. */
const order = () =>
  [...document.querySelectorAll('[data-card]')]
    .filter((card) => card.childElementCount > 0)
    .map((card) => card.getAttribute('data-card'));

const mine: Dashboard['myUnit'] = {
  ok: true,
  data: {
    unit: 502,
    outstanding: 0,
    thisMonth: 0,
    earlier: 0,
    nextShift: { start: '2026-10', end: '2026-11', current: true },
    payments: [],
  },
};

describe('the home’s widgets', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-02T18:00:00Z'));
  });
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('puts first, for an owner, its depto and the collection', async () => {
    home(owner502, dashboardOf({ audience: 'OWNER', myUnit: mine }));

    await screen.findByRole('region', { name: 'Tu depto' });
    expect(order().slice(0, 2)).toEqual(['myUnit', 'collection']);
  });

  it('puts first, for whoever administers, what to do and this week', async () => {
    home(owner502, dashboardOf({ audience: 'ADMINISTRATOR', myUnit: mine }));

    await screen.findByRole('region', { name: 'Esta semana en el edificio' });
    // Nothing is pending, so «Pendientes» takes no room.
    expect(order().slice(0, 2)).toEqual(['week', 'shift']);
  });

  it('puts first, for the superadmin, the system', async () => {
    home(superadmin, dashboardOf({ audience: 'SUPERADMIN', system: systemOf() }));

    await screen.findByRole('region', { name: 'Sistema' });
    expect(order()[0]).toBe('system');
  });

  it('keeps the rest when a widget fails, and retries it', async () => {
    const user = userEvent.setup();
    const api = home(tenant302, dashboardOf({ audience: 'READER', expenses: { ok: false } }));

    const failed = await screen.findByRole('region', { name: 'Gastos' });
    expect(failed).toHaveTextContent('No se pudo cargar.');
    expect(screen.getByRole('region', { name: 'Tarifas vigentes' })).toHaveTextContent(
      'Cuota mensual$700.00',
    );
    // One request for every widget.
    expect(api.callsTo('GET /api/dashboard')).toHaveLength(1);
    await user.click(within(failed).getByRole('button', { name: 'Reintentar' }));
    await vi.waitFor(() => expect(api.callsTo('GET /api/dashboard')).toHaveLength(2));
  });

  it('adds up the expenses by type and opens the year’s summary', async () => {
    home(tenant302, dashboardOf({ audience: 'READER' }));

    const expenses = await screen.findByRole('region', { name: 'Gastos' });
    expect(expenses).toHaveTextContent('noviembre no se ha abierto.');
    expect(expenses).toHaveTextContent('2026$5,730.00');
    expect(expenses).toHaveTextContent('Limpieza$810.00 · 14%');
    expect(within(expenses).getByRole('img', { name: 'Otros egresos: 54%' })).toBeInTheDocument();
    expect(within(expenses).getByRole('link', { name: 'Ver resumen' })).toHaveAttribute(
      'href',
      '/history/summary?from=2026-01&to=2026-12',
    );
  });

  it('tells how many months the cash lasts, over its line', async () => {
    home(tenant302, dashboardOf({ audience: 'READER' }));

    const cash = await screen.findByRole('region', { name: 'Caja' });
    expect(await within(cash).findByText(/Alcanza para/)).toHaveTextContent(
      'Alcanza para 3.8 meses de gasto, a $1,580.00 al mes (promedio de los últimos 3 meses).',
    );
    expect(within(cash).getByRole('img', { name: 'Saldo al cierre de cada mes' })).toBeVisible();
  });

  it('lists this week and the year’s biggest expenses', async () => {
    home(
      tenant302,
      dashboardOf({
        week: {
          ok: true,
          data: {
            from: '2026-11-02',
            to: '2026-11-08',
            days: [
              {
                date: '2026-11-02',
                events: [
                  {
                    kind: 'CLOSE_DEADLINE',
                    months: [{ month: '2026-10', closed: false }],
                    units: [502],
                  },
                ],
              },
              {
                date: '2026-11-07',
                events: [{ kind: 'GARBAGE', week: '2026-11-02', status: 'UPCOMING' }],
              },
            ],
          },
        },
        biggestExpenses: {
          ok: true,
          data: {
            year: 2026,
            rows: [
              { date: '2026-09-20', description: 'Bomba de agua', amount: 250000 },
              { date: '2026-10-02', description: null, amount: 30000 },
            ],
          },
        },
      }),
    );

    const week = await screen.findByRole('region', { name: 'Esta semana en el edificio' });
    expect(
      within(week)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Hoy', 'sábado, 7 de noviembre']);
    expect(week).toHaveTextContent('Último día de Depto 502 para cerrar octubre');
    expect(week).toHaveTextContent('Basura: semana del 2–8 nov, por pagar');
    const biggest = screen.getByRole('region', { name: 'Mayores gastos de 2026' });
    expect(
      within(biggest)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['20 sepBomba de agua$2,500.00', '2 octSin descripción$300.00']);
  });

  it('tells the superadmin what needs looking at, in words', async () => {
    home(superadmin, dashboardOf({ audience: 'SUPERADMIN', system: systemOf() }));

    const system = await screen.findByRole('region', { name: 'Sistema' });
    expect(system).toHaveTextContent('Versiónv1.12.0');
    // Two days without a nightly backup.
    expect(system).toHaveTextContent(
      'Último respaldo con copia en B2hace 2 d: revisa el respaldo nocturno',
    );
    expect(system).toHaveTextContent('Correos en cola2, el más antiguo hace 3 h');
    expect(system).toHaveTextContent('1 fallidos, 0 vencidos');
    expect(system).toHaveTextContent('Enviar los recordatoriosfalló en su última corrida');
    expect(system).toHaveTextContent('Borrar los archivos sin usarno ha corrido');
    expect(system).not.toHaveTextContent('Abrir el mes');
    expect(system).toHaveTextContent('inquilino.302su último día: 10 nov');
  });

  it('stacks two columns from a tablet up, the main one on the left', async () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: query === '(min-width: 48rem)',
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    home(owner502, dashboardOf({ audience: 'OWNER', myUnit: mine }));

    const mineCard = await screen.findByRole('region', { name: 'Tu depto' });
    const columns = mineCard.closest('[data-card]')!.parentElement!.parentElement!.children;
    expect(columns).toHaveLength(2);
    expect(
      within(columns[1] as HTMLElement).getByRole('region', { name: 'Cobranza' }),
    ).toBeVisible();
  });
});

function systemOf(): NonNullable<Dashboard['system']> {
  const hoursAgo = (hours: number) =>
    new Date(Date.parse('2026-11-02T18:00:00Z') - hours * 3_600_000).toISOString();
  return {
    ok: true,
    data: {
      version: 'v1.12.0',
      backups: { lastNightly: hoursAgo(48), lastLocal: null },
      jobs: [
        { name: 'open-current-month', lastRunAt: hoursAgo(18), failed: false, late: false },
        { name: 'send-reminders', lastRunAt: hoursAgo(9), failed: true, late: false },
        { name: 'purge-files', lastRunAt: null, failed: false, late: true },
      ],
      emails: {
        delivers: true,
        pending: 2,
        oldestPendingAt: hoursAgo(3),
        failed: 1,
        expired: 0,
        since: hoursAgo(7 * 24),
      },
      expiring: [{ username: 'inquilino.302', role: 'READER', unit: 302, expiresOn: '2026-11-10' }],
    },
  };
}
