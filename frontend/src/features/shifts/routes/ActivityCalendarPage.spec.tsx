import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActivityCalendar, ActivityEvent } from '@depadmin/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, sessionFor, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

/** December 2026 as the API answers it: 401 takes over from 501, which covered 502. */
function december(month = '2026-12'): ActivityCalendar {
  const handover: ActivityEvent = { kind: 'HANDOVER', units: [502, 501], lastDay: '2026-12-05' };
  const events: Record<number, ActivityEvent[]> = {
    1: [
      {
        kind: 'SHIFT_START',
        period: { start: '2026-12', end: '2027-01' },
        scheduledUnit: 401,
        administrators: [401],
      },
      handover,
    ],
    2: [handover, { kind: 'CLEANING', visits: 1 }],
    3: [handover],
    4: [handover],
    5: [
      handover,
      {
        kind: 'CLOSE_DEADLINE',
        months: [
          { month: '2026-10', closed: true },
          { month: '2026-11', closed: false },
        ],
        units: [501],
      },
      { kind: 'GARBAGE', week: '2026-11-30', status: 'PENDING' },
    ],
    12: [{ kind: 'GARBAGE', week: '2026-12-07', status: 'UPCOMING' }],
  };
  return {
    month,
    today: '2026-12-03',
    days: Array.from({ length: 31 }, (_, index) => ({
      date: `${month}-${String(index + 1).padStart(2, '0')}`,
      events: month === '2026-12' ? (events[index + 1] ?? []) : [],
    })),
  };
}

describe('activity calendar', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('shows a reader the month day by day, with nothing to do on it', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/activity-calendar': ({ search }) =>
        Response.json(december(search.get('month') ?? '')),
    });
    renderApp('/shifts/calendar?month=2026-12');

    expect(
      await screen.findByRole('heading', { name: 'Calendario de actividades' }),
    ).toBeInTheDocument();
    const grid = await screen.findByRole('table', { name: 'diciembre 2026' });
    // Tuesday the 1st: Monday's cell is empty.
    const firstWeek = within(grid).getAllByRole('row')[1]!;
    expect(within(firstWeek).getAllByRole('cell')[1]).toHaveTextContent(
      '1Empieza un turno, Días de entrega',
    );
    expect(within(grid).getByText('3').closest('td')).toHaveAttribute('aria-current', 'date');

    const days = screen.getByRole('region', { name: 'Día por día' });
    expect(
      within(days).getByText('Empieza el turno de Depto 401 (dic 2026 – ene 2027)'),
    ).toBeInTheDocument();
    expect(
      within(days).getAllByText('Entrega de Deptos 502 y 501: hasta el 5 de diciembre'),
    ).toHaveLength(5);
    expect(
      within(days).getByText('Último día de Depto 501 para cerrar octubre (cerrado) y noviembre'),
    ).toBeInTheDocument();
    expect(
      within(days).getByText('Basura: semana del 30 nov – 6 dic, por confirmar'),
    ).toBeInTheDocument();
    expect(within(days).getByText('Limpieza')).toBeInTheDocument();

    // Only moving between months: a reader has nothing to record, and neither does anyone here.
    const buttons = within(screen.getByRole('main')).getAllByRole('button');
    expect(
      buttons.map((button) => button.textContent || button.getAttribute('aria-label')),
    ).toEqual(['Mes anterior', 'Mes siguiente']);
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(await screen.findByText('Nada registrado este mes.')).toBeInTheDocument();
    expect(
      api.callsTo('GET /api/activity-calendar').map(({ search }) => search.get('month')),
    ).toEqual(['2026-12', '2027-01']);
  });
});
