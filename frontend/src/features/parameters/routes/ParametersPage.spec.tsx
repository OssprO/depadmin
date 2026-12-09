import type { RatesResponse, Reform, ReformsResponse, VotingRulesResponse } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, sessionFor, superadmin } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

type History = RatesResponse['rates'][number]['history'];

const unchanged = (amount: number): History => [
  {
    effectiveFrom: '2026-08-01',
    amount,
    agreement: null,
    reformId: null,
    upcoming: false,
    withdrawable: false,
  },
];

function rates(canChange: boolean, feeHistory = unchanged(70000)): RatesResponse {
  return {
    canChange,
    rates: [
      { rate: 'maintenanceFee', current: 70000, history: feeHistory, earliestMonth: '2026-12' },
      {
        rate: 'cleaningPerVisit',
        current: 27000,
        history: unchanged(27000),
        earliestMonth: '2026-12',
      },
      {
        rate: 'garbageWeekly',
        current: 15000,
        history: unchanged(15000),
        earliestMonth: '2026-12',
      },
      {
        rate: 'shiftSkipPenalty',
        current: 50000,
        history: unchanged(50000),
        earliestMonth: '2026-12',
      },
    ],
  };
}

const AGREEMENT = 'Asamblea de noviembre: la cuota sube a $800';

const january: History[number] = {
  effectiveFrom: '2027-01-01',
  amount: 80000,
  agreement: { on: '2026-11-10', summary: AGREEMENT },
  reformId: null,
  upcoming: true,
  withdrawable: true,
};
const REFORM = '6b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';
const voted: History[number] = {
  effectiveFrom: '2027-03-01',
  amount: 85000,
  agreement: { on: '2026-12-02', summary: 'Votación «Cuota a $850»: 7 de los 10 deptos a favor' },
  reformId: REFORM,
  upcoming: true,
  withdrawable: false,
};

const votingRules = (): VotingRulesResponse => [
  { rule: 'votingMajority', current: 6, history: [] },
  { rule: 'votingDays', current: 15, history: [] },
];
const noReforms = (canPropose: boolean): ReformsResponse => ({ canPropose, reforms: [] });

/** The reform the form creates: the fee to $750 from January. */
const proposedFee = (): Reform => ({
  id: REFORM,
  target: 'PARAMETER',
  kind: null,
  title: 'Cuota de mantenimiento a $750.00 desde enero 2027',
  status: 'DRAFT',
  baseVersion: null,
  parameter: 'maintenanceFee',
  value: 75000,
  appliesFrom: '2027-01',
  appliedFrom: null,
  proposerUnit: 501,
  publishedAt: null,
  closesOn: null,
  decidedAt: null,
  tally: { inFavor: 0, against: 0, pending: 10, inactive: 0 },
  reason: 'Subió la luz.',
  text: null,
  baseText: null,
  currentValue: 70000,
  majority: null,
  resultingVersion: null,
  votes: [],
  can: {
    edit: false,
    publish: true,
    withdraw: true,
    update: false,
    vote: false,
    apply: false,
    unapply: false,
  },
});

describe('ParametersPage', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('shows everyone the rates and the rules of the votes; proposing is the shift administrator’s', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/rates': () => Response.json(rates(false)),
      'GET /api/voting-rules': () => Response.json(votingRules()),
      'GET /api/parameters/reforms': () => Response.json(noReforms(false)),
    });
    renderApp('/parameters');

    const fee = await screen.findByRole('region', { name: 'Cuota de mantenimiento' });
    expect(within(fee).getByText('$700.00')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Basura' })).toHaveTextContent('$150.00');
    expect(await screen.findByRole('region', { name: 'Mayoría para aprobar' })).toHaveTextContent(
      '6 deptos',
    );
    expect(screen.getByRole('region', { name: 'Plazo para votar' })).toHaveTextContent('15 días');
    expect(await screen.findByText('Todavía no hay cambios propuestos.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Proponer cambio/ })).not.toBeInTheDocument();
  });

  it('lets the shift administrator propose a change, which goes to its vote', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/rates': () => Response.json(rates(true)),
      'GET /api/voting-rules': () => Response.json(votingRules()),
      'GET /api/parameters/reforms': () => Response.json(noReforms(true)),
      'POST /api/parameters/reforms': () => Response.json(proposedFee(), { status: 201 }),
      [`GET /api/reforms/${REFORM}`]: () => Response.json(proposedFee()),
    });
    renderApp('/parameters');

    await userEvent.click(await screen.findByRole('button', { name: /Proponer cambio/ }));
    const form = await screen.findByRole('dialog');
    await userEvent.type(within(form).getByLabelText('Importe nuevo ($)'), '750');
    const from = within(form).getByLabelText('Desde');
    await userEvent.clear(from);
    await userEvent.type(from, '2027-01');
    await userEvent.type(within(form).getByLabelText('Por qué se propone'), 'Subió la luz.');
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar borrador' }));

    expect(
      await screen.findByRole('heading', { name: /Cuota de mantenimiento a \$750/ }),
    ).toBeInTheDocument();
    expect(api.callsTo('POST /api/parameters/reforms')[0]?.body).toEqual({
      parameter: 'maintenanceFee',
      value: 75000,
      appliesFrom: '2027-01',
      title: 'Cuota de mantenimiento a $750.00 desde enero 2027',
      reason: 'Subió la luz.',
    });
    expect(screen.getByRole('region', { name: 'Qué cambia' })).toHaveTextContent(
      '$700.00 → $750.00, desde enero 2027',
    );
  });

  it('checks the value of a rule of the votes before sending it', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/rates': () => Response.json(rates(true)),
      'GET /api/voting-rules': () => Response.json(votingRules()),
      'GET /api/parameters/reforms': () => Response.json(noReforms(true)),
    });
    renderApp('/parameters');

    await userEvent.click(await screen.findByRole('button', { name: /Proponer cambio/ }));
    const form = await screen.findByRole('dialog');
    await userEvent.selectOptions(
      within(form).getByLabelText('Qué cambia'),
      'Mayoría para aprobar',
    );
    await userEvent.type(within(form).getByLabelText('Valor nuevo'), '11');
    await userEvent.type(within(form).getByLabelText('Por qué se propone'), 'Más consenso.');
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar borrador' }));

    expect(await within(form).findByText('Entre 1 y 10')).toBeInTheDocument();
    expect(api.callsTo('POST /api/parameters/reforms')).toHaveLength(0);
  });

  it('links a change to the vote that approved it; only one from an assembly is taken back', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/rates': () => Response.json(rates(true, [...unchanged(70000), january, voted])),
      'GET /api/voting-rules': () => Response.json(votingRules()),
      'GET /api/parameters/reforms': () => Response.json(noReforms(true)),
      'DELETE /api/rates/changes/maintenanceFee/2027-01': () => new Response(null, { status: 204 }),
    });
    renderApp('/parameters');

    const scheduled = await screen.findByRole('list', { name: 'Cambios programados' });
    expect(
      within(scheduled).getByRole('link', { name: /Votación «Cuota a \$850»/ }),
    ).toHaveAttribute('href', `/parameters/reforms/${REFORM}`);
    expect(within(scheduled).getAllByRole('button', { name: /^Quitar/ })).toHaveLength(1);
    await userEvent.click(within(scheduled).getByRole('button', { name: /^Quitar/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, quitar' }));

    await vi.waitFor(() =>
      expect(api.callsTo('DELETE /api/rates/changes/maintenanceFee/2027-01')).toHaveLength(1),
    );
  });

  it('lists each change by its vote: the tally, the deadline, or whether it was applied (phase 43)', async () => {
    const summary = (
      id: string,
      title: string,
      status: Reform['status'],
      more: Partial<ReformsResponse['reforms'][number]> = {},
    ): ReformsResponse['reforms'][number] => ({
      id,
      target: 'PARAMETER',
      kind: null,
      title,
      status,
      baseVersion: null,
      parameter: 'maintenanceFee',
      value: 75000,
      appliesFrom: '2027-01',
      appliedFrom: null,
      proposerUnit: 501,
      publishedAt: null,
      closesOn: null,
      decidedAt: null,
      tally: { inFavor: 0, against: 0, pending: 10, inactive: 0 },
      ...more,
    });
    const tally = (inFavor: number, against: number) => ({
      inFavor,
      against,
      pending: 10 - inFavor - against,
      inactive: 0,
    });
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/rates': () => Response.json(rates(true)),
      'GET /api/voting-rules': () => Response.json(votingRules()),
      'GET /api/parameters/reforms': () =>
        Response.json({
          canPropose: true,
          reforms: [
            summary('0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d41', 'Basura a $160', 'VOTING', {
              closesOn: '2026-12-20',
              tally: tally(3, 1),
            }),
            summary('0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d42', 'Limpieza a $300', 'DRAFT'),
            summary('0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d43', 'Multa a $600', 'OUTDATED'),
            summary('0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d44', 'Cuota a $750', 'APPROVED', {
              tally: tally(6, 0),
            }),
            summary('0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d45', 'Cuota a $800', 'APPROVED', {
              appliedFrom: '2027-02',
              tally: tally(7, 1),
            }),
            summary('0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d46', 'Cuota a $900', 'REJECTED', {
              tally: tally(2, 5),
            }),
          ],
        }),
    });
    renderApp('/parameters');

    const reforms = await screen.findByRole('region', { name: 'Cambios por votación' });
    const line = async (title: string) =>
      (await within(reforms).findByRole('link', { name: new RegExp(title.replace('$', '\\$')) }))
        .textContent;
    expect(await line('Basura a $160')).toMatch(
      /3 a favor · 1 en contra · se vota hasta el .*20 de diciembre de 2026/,
    );
    expect(await line('Limpieza a $300')).toContain('Solo tú lo ves hasta que lo publiques');
    expect(await line('Multa a $600')).toContain('Otra reforma se aprobó antes');
    expect(await line('Cuota a $750')).toContain('Aprobada: falta aplicarla');
    expect(await line('Cuota a $800')).toContain('Aplicada desde febrero 2027');
    expect(await line('Cuota a $900')).toContain('2 a favor · 5 en contra');
    expect(within(reforms).getByRole('link', { name: /Cuota a \$900/ })).toHaveAttribute(
      'href',
      '/parameters/reforms/0b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d46',
    );
  });

  it('is reachable from «Más»', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(owner501) });
    renderApp('/more');

    expect(await screen.findByRole('link', { name: /Parámetros/ })).toHaveAttribute(
      'href',
      '/parameters',
    );
  });
});
