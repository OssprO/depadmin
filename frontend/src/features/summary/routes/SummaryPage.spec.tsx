import type { Summary } from '@depadmin/shared';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { historyOf } from '@/test/books';
import { fakeApi, owner501, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// The summary of a period (phase 28).

const categories = (
  payments: number,
  other: number,
  garbage: number,
  cleaning: number,
  expenses: number,
) => ({
  UNIT_PAYMENT: payments,
  OTHER_INCOME: other,
  GARBAGE: garbage,
  CLEANING: cleaning,
  OTHER_EXPENSE: expenses,
});

const UNITS = [101, 102, 201, 202, 301, 302, 401, 402, 501, 502] as const;

const summary = (): Summary => ({
  from: '2026-01',
  to: '2026-12',
  months: [
    {
      month: '2026-08',
      status: 'CLOSED',
      historical: false,
      openingBalance: 500000,
      income: 140000,
      expense: 42000,
      closingBalance: 598000,
      byCategory: categories(140000, 0, 15000, 27000, 0),
    },
    {
      month: '2026-09',
      status: 'CLOSED',
      historical: false,
      openingBalance: 598000,
      income: 120000,
      expense: 262000,
      closingBalance: 456000,
      byCategory: categories(70000, 50000, 0, 0, 262000),
    },
    {
      month: '2026-10',
      status: 'OPEN',
      historical: false,
      openingBalance: 456000,
      income: 140000,
      expense: 30000,
      closingBalance: 566000,
      byCategory: categories(140000, 0, 0, 0, 30000),
    },
  ],
  openingBalance: 500000,
  income: 400000,
  expense: 334000,
  closingBalance: 566000,
  byCategory: categories(350000, 50000, 15000, 27000, 292000),
  biggestExpenses: [
    { date: '2026-09-20', description: 'Bomba de agua', amount: 250000 },
    { date: '2026-10-02', description: 'Pintura', amount: 30000 },
  ],
  cutover: '2026-08',
  fees: [
    { month: '2026-08', charged: 700000, onTime: 70000, late: 140000, owed: 490000 },
    { month: '2026-09', charged: 700000, onTime: 70000, late: 70000, owed: 560000 },
    { month: '2026-10', charged: 700000, onTime: 0, late: 0, owed: 700000 },
  ],
  arrears: UNITS.map((unit) => ({
    unit,
    months: ['2026-08', '2026-09', '2026-10'].map((month, index) => ({
      month,
      monthsOwed: unit === 402 ? index + 1 : 0,
      owed: unit === 402 ? (index + 1) * 70000 : 0,
    })),
  })),
});

describe('the summary of a period', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is reached from the history and shows this year by default: totals, charts and their figures', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-03T18:00:00Z'));
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/months': () => Response.json(historyOf()),
      'GET /api/summary': () => Response.json(summary()),
    });
    renderApp('/history');

    await userEvent.click(await screen.findByRole('link', { name: /Resumen del año/ }));

    expect(await screen.findByRole('heading', { name: 'Resumen' })).toBeInTheDocument();
    const [call] = api.callsTo('GET /api/summary');
    expect([call?.search.get('from'), call?.search.get('to')]).toEqual(['2026-01', '2026-12']);
    expect(await screen.findByText('Saldo al final')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Totales' })).toHaveTextContent(
      'Saldo al inicio$5,000.00Ingresos$4,000.00Egresos$3,340.00Saldo al final$5,660.00',
    );
    expect(screen.getByRole('button', { name: '2026' })).toHaveAttribute('aria-pressed', 'true');

    const months = screen.getByRole('region', { name: 'Mes por mes' });
    expect(
      within(months).getByRole('img', {
        name: 'Ingresos y egresos de cada mes',
      }),
    ).toBeInTheDocument();
    expect(within(months).getByRole('row', { name: /octubre 2026 \(abierto\)/ })).toHaveTextContent(
      '$1,400.00$300.00$5,660.00',
    );
    const types = screen.getByRole('region', { name: 'De dónde entró y en qué se gastó' });
    expect(within(types).getByText(/Otros egresos/).parentElement).toHaveTextContent(
      '$2,920.00 · 87%',
    );
    expect(within(types).getByText('Bomba de agua')).toBeInTheDocument();
    const fees = screen.getByRole('region', { name: 'Cuotas cobradas' });
    expect(
      within(fees).getByRole('img', { name: 'agosto 2026: 10% a tiempo' }),
    ).toBeInTheDocument();
    const arrears = screen.getByRole('region', { name: 'Atrasos por depto' });
    expect(within(arrears).getByRole('row', { name: /^402/ })).toHaveTextContent('123$2,100.00');
    expect(screen.getByRole('button', { name: /Descargar PDF/ })).toBeInTheDocument();
  });

  it('changes its period from the address, and refuses more than 24 months', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/months': () => Response.json(historyOf()),
      'GET /api/summary': () => Response.json(summary()),
    });
    renderApp('/history/summary?from=2026-08&to=2026-10');

    expect(await screen.findByLabelText('Desde')).toHaveValue('2026-08');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-10');
    await vi.waitFor(() => expect(api.callsTo('GET /api/summary')).toHaveLength(1));

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2024-01' } });
    expect(
      await screen.findByText('Elige de 1 a 24 meses, y que el último no sea anterior al primero.'),
    ).toBeInTheDocument();
    expect(api.callsTo('GET /api/summary')).toHaveLength(1);
  });

  it('says the accounts start at the cut-over for a period of the history', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/months': () => Response.json(historyOf()),
      'GET /api/summary': () =>
        Response.json({
          ...summary(),
          fees: [],
          arrears: [],
          months: summary().months.map((m) => ({ ...m, historical: true })),
        }),
    });
    renderApp('/history/summary?from=2023-01&to=2023-12');

    expect(
      await screen.findByText(/Las cuentas por depto empiezan en agosto 2026/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Atrasos por depto' })).toBeNull();
  });
});
