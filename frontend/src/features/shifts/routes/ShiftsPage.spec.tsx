import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MAX_CALENDAR_MONTHS } from '@depadmin/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, problem, sessionFor, superadmin, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';
import { currentShift, monthsBetween, shiftMonth, skip502 } from '@/test/shifts';

describe('shifts', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('shows the current shift on the dashboard and reminds the outgoing owner', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/shifts/current': () =>
        Response.json(currentShift({ current: shiftMonth('2026-10', { canDelegate: true }) })),
    });
    renderApp('/');

    expect(await screen.findByText('oct–nov 2026: Depto 502')).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: 'Depto 502, En turno' })).toBeInTheDocument();
    expect(screen.getByText(/Sigue: Depto 401/)).toBeInTheDocument();
    expect(screen.getByText(/Si Depto 502 no toma el turno/)).toBeInTheDocument();
  });

  it('shows the whole cycle and goes back to where the rotation starts, never failing', async () => {
    const months = (search: URLSearchParams) =>
      monthsBetween(search.get('from') ?? '', search.get('to') ?? '').length;
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      // Three and a half years in: two whole cycles, and a period, lie behind.
      'GET /api/shifts/current': () =>
        Response.json(
          currentShift({ current: shiftMonth('2030-02'), next: shiftMonth('2030-04') }),
        ),
      // Like the API: a longer range is refused, and the calendar would fail.
      'GET /api/shifts/calendar': ({ search }) =>
        months(search) > MAX_CALENDAR_MONTHS
          ? problem(422, 'CALENDAR_RANGE_INVALID')
          : Response.json(
              monthsBetween(search.get('from')!, search.get('to')!).map((month) =>
                shiftMonth(month),
              ),
            ),
    });
    renderApp('/shifts');

    const cycle = await screen.findByRole('list', { name: 'Ciclo de turnos' });
    expect(within(cycle).getAllByRole('region')).toHaveLength(10);
    expect(within(cycle).getAllByTestId('mini-blueprint')).toHaveLength(10);
    expect(screen.getByText(/Tu próximo turno/).parentElement).toHaveTextContent(
      'Tu próximo turno: agosto y septiembre 2031.',
    );
    for (let tap = 0; tap < 5; tap++) {
      const earlier = screen.queryByRole('button', { name: 'Ver turnos anteriores' });
      if (!earlier) break;
      const asked = api.callsTo('GET /api/shifts/calendar').length;
      await userEvent.click(earlier);
      await vi.waitFor(() =>
        expect(api.callsTo('GET /api/shifts/calendar').length).toBeGreaterThan(asked),
      );
      await screen.findByRole('list', { name: 'Ciclo de turnos' });
    }

    const ranges = api
      .callsTo('GET /api/shifts/calendar')
      .map(({ search }) => `${search.get('from')}..${search.get('to')}`);
    expect([...new Set(ranges)]).toEqual([
      '2030-02..2031-09',
      '2028-06..2030-01',
      '2026-10..2028-05',
      '2026-08..2026-09',
    ]);
    const all = within(screen.getByRole('list', { name: 'Ciclo de turnos' })).getAllByRole(
      'region',
    );
    expect(all).toHaveLength(31);
    expect(all[0]).toHaveAccessibleName('Turno ago–sep 2026');
    expect(screen.queryByRole('button', { name: 'Ver turnos anteriores' })).not.toBeInTheDocument();
    expect(screen.queryByText('No se pudo cargar el calendario.')).not.toBeInTheDocument();
  });

  it('marks the owner’s own shift and a skipped shift’s penalty', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/shifts/current': () =>
        Response.json(
          currentShift({ current: shiftMonth('2026-08'), next: shiftMonth('2026-10') }),
        ),
      'GET /api/shifts/calendar': ({ search }) =>
        Response.json(
          monthsBetween(search.get('from')!, search.get('to')!).map((month) =>
            ['2026-10', '2026-11'].includes(month)
              ? shiftMonth(month, { delegation: skip502, skipPenalty: 50_000 })
              : shiftMonth(month),
          ),
        ),
    });
    renderApp('/shifts');

    expect(await screen.findByText(/Tu turno es el actual/)).toBeInTheDocument();
    expect(screen.getByText(/Tu turno es el actual/).parentElement).toHaveTextContent(
      'Tu turno es el actual: agosto y septiembre 2026. El siguiente: abril y mayo 2028.',
    );
    const mine = screen.getByRole('region', { name: 'Turno ago–sep 2026' });
    expect(within(mine).getByText('Tu turno')).toBeInTheDocument();
    const skipped = screen.getByRole('region', { name: 'Turno oct–nov 2026' });
    expect(
      within(skipped).getByText('Multa a Depto 502: $1,000.00 (2 meses de $500.00).'),
    ).toBeInTheDocument();
    expect(within(skipped).getByText(/Depto 501 cubre a Depto 502/)).toBeInTheDocument();
  });

  it('shares the schedule of the months chosen as a PDF', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': ({ search }) =>
        Response.json(
          monthsBetween(search.get('from')!, search.get('to')!).map((month) => shiftMonth(month)),
        ),
      'GET /api/shifts.pdf': () =>
        new Response('%PDF-1.3', { headers: { 'Content-Type': 'application/pdf' } }),
    });
    // jsdom has no object URLs: the download saves through a link, which the spec intercepts.
    const stub = (key: string, value: unknown) =>
      Object.defineProperty(URL, key, { value, configurable: true, writable: true });
    stub('createObjectURL', () => 'blob:file');
    stub('revokeObjectURL', () => undefined);
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    renderApp('/shifts');

    const share = await screen.findByRole('region', { name: 'Compartir el calendario de turnos' });
    expect(within(share).getByLabelText('Desde')).toHaveValue('2026-10');
    expect(within(share).getByLabelText('Hasta')).toHaveValue('2028-05');
    await userEvent.clear(within(share).getByLabelText('Hasta'));
    await userEvent.type(within(share).getByLabelText('Hasta'), '2030-01');
    expect(within(share).getByRole('status')).toHaveTextContent('Elige de 1 a 36 meses.');
    await userEvent.clear(within(share).getByLabelText('Hasta'));
    await userEvent.type(within(share).getByLabelText('Hasta'), '2027-03');
    await userEvent.click(within(share).getByRole('button', { name: 'Descargar PDF' }));

    await vi.waitFor(() => expect(api.callsTo('GET /api/shifts.pdf')).toHaveLength(1));
    const [call] = api.callsTo('GET /api/shifts.pdf');
    expect([call?.search.get('from'), call?.search.get('to')]).toEqual(['2026-10', '2027-03']);
    await vi.waitFor(() => expect(saved).toEqual(['turnos-2026-10-a-2027-03.pdf']));
    vi.restoreAllMocks();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('lets the outgoing owner record that the next depto skips its shift', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': () =>
        Response.json(
          ['2026-10', '2026-11', '2026-12', '2027-01'].map((month) =>
            shiftMonth(month, { canDelegate: month === '2026-10' }),
          ),
        ),
      'POST /api/shifts/delegations': () => Response.json(skip502, { status: 201 }),
    });
    renderApp('/shifts');

    const period = await screen.findByRole('region', { name: 'Turno oct–nov 2026' });
    expect(within(period).getByText('Actual')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Turno dic 2026 – ene 2027' })).queryByRole(
        'button',
      ),
    ).not.toBeInTheDocument();
    await userEvent.click(within(period).getByRole('button', { name: 'Registrar entrega' }));
    await userEvent.selectOptions(await screen.findByLabelText('Quién lo cubre'), 'Depto 501');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await vi.waitFor(() => expect(api.callsTo('POST /api/shifts/delegations')).toHaveLength(1));
    expect(api.callsTo('POST /api/shifts/delegations')[0]?.body).toEqual({
      from: '2026-10',
      to: '2026-11',
      delegateUnit: 501,
      reason: 'SKIPPED_SHIFT',
    });
    await vi.waitFor(() =>
      expect(api.callsTo('GET /api/shifts/calendar').length).toBeGreaterThan(1),
    );
  });

  it('lets the outgoing owner say who covers an inactive depto, with no penalty', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': () =>
        Response.json(
          ['2026-10', '2026-11'].map((month) =>
            shiftMonth(month, {
              scheduledUnitActive: false,
              responsibleUnits: [],
              canDelegate: month === '2026-10',
            }),
          ),
        ),
      'POST /api/shifts/delegations': () =>
        Response.json({ ...skip502, reason: 'INACTIVE_UNIT' }, { status: 201 }),
    });
    renderApp('/shifts');

    const period = await screen.findByRole('region', { name: 'Turno oct–nov 2026' });
    expect(
      within(period).getByText(/lo asigna el depto saliente en su entrega/),
    ).toBeInTheDocument();
    await userEvent.click(within(period).getByRole('button', { name: 'Registrar entrega' }));
    expect(await screen.findByText(/Depto 502 está inactivo/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Quién lo cubre'), 'Depto 501');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await vi.waitFor(() => expect(api.callsTo('POST /api/shifts/delegations')).toHaveLength(1));
    expect(api.callsTo('POST /api/shifts/delegations')[0]?.body).toMatchObject({
      reason: 'INACTIVE_UNIT',
    });
  });

  it('lets the outgoing owner take back their handover', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': () =>
        Response.json([
          shiftMonth('2026-10', { delegation: skip502, canCancel: true }),
          shiftMonth('2026-11', { delegation: skip502, canCancel: true }),
        ]),
      [`POST /api/shifts/delegations/${skip502.id}/cancel`]: () => Response.json(skip502),
    });
    renderApp('/shifts');

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, cancelar' }));

    await vi.waitFor(() =>
      expect(api.callsTo(`POST /api/shifts/delegations/${skip502.id}/cancel`)).toHaveLength(1),
    );
  });

  it('asks who covers before saving', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': () =>
        Response.json([shiftMonth('2026-10', { canDelegate: true }), shiftMonth('2026-11')]),
    });
    renderApp('/shifts');

    await userEvent.click(await screen.findByRole('button', { name: 'Registrar entrega' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Elige un depto')).toBeInTheDocument();
    expect(api.callsTo('POST /api/shifts/delegations')).toHaveLength(0);
  });

  it('lets the superadmin cancel a delegation', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': () =>
        Response.json([
          shiftMonth('2026-10', { delegation: skip502, canCancel: true }),
          shiftMonth('2026-11', { delegation: skip502, canCancel: true }),
        ]),
      [`POST /api/shifts/delegations/${skip502.id}/cancel`]: () => Response.json(skip502),
    });
    renderApp('/shifts');

    expect(
      await screen.findByText('Depto 501 cubre a Depto 502 (no tomó el turno).'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText(/se le retiran las multas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar' }));

    await vi.waitFor(() =>
      expect(api.callsTo(`POST /api/shifts/delegations/${skip502.id}/cancel`)).toHaveLength(1),
    );
  });

  it('does not offer to cancel a delegation that covers a closed month', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/shifts/current': () => Response.json(currentShift()),
      'GET /api/shifts/calendar': () =>
        Response.json([
          shiftMonth('2026-10', { delegation: skip502 }),
          shiftMonth('2026-11', { delegation: skip502 }),
        ]),
    });
    renderApp('/shifts');

    expect(
      await screen.findByText('Depto 501 cubre a Depto 502 (no tomó el turno).'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  });
});
