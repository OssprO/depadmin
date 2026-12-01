import type { GoverningDocument, Reform, ReformsResponse } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// Reforms and votes (ADR-0038).

const ID = '6b1d2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e';
const base = '## Ruido\n- Sábado y domingo, hasta las 2:00.';
const proposed = '## Ruido\n- Sábado y domingo, hasta la 1:00.';
const owner401 = {
  ...owner501,
  id: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
  username: '401',
  unit: 401,
} as typeof owner501;

const rules: GoverningDocument = {
  kind: 'HOUSE_RULES',
  current: {
    number: 1,
    effectiveFrom: '2023-01-14',
    validUntil: null,
    reason: 'Minuta de la reunión del 14 de enero de 2023',
    origin: 'INITIAL',
    recordedAt: '2026-12-01T18:00:00.000Z',
    text: base,
    parameters: { cuota: 70000, limpieza: 27000, basura: 15000, multa: 50000 },
  },
  versions: [
    {
      number: 1,
      effectiveFrom: '2023-01-14',
      validUntil: null,
      reason: 'Minuta de la reunión del 14 de enero de 2023',
      origin: 'INITIAL',
      recordedAt: '2026-12-01T18:00:00.000Z',
    },
  ],
  canSetInitial: false,
};

const UNITS = [101, 102, 201, 202, 301, 302, 401, 402, 501, 502] as const;

function reform(overrides: Partial<Reform> = {}): Reform {
  return {
    id: ID,
    target: 'DOCUMENT',
    kind: 'HOUSE_RULES',
    parameter: null,
    value: null,
    appliesFrom: null,
    appliedFrom: null,
    currentValue: null,
    title: 'Ruido el fin de semana',
    status: 'VOTING',
    baseVersion: 1,
    proposerUnit: 401,
    publishedAt: '2026-12-02T18:00:00.000Z',
    closesOn: '2026-12-17',
    decidedAt: null,
    tally: { inFavor: 1, against: 0, pending: 8, inactive: 1 },
    reason: 'Se pidió terminar a la 1:00 los sábados.',
    text: proposed,
    baseText: base,
    majority: 6,
    resultingVersion: null,
    votes: UNITS.map((unit) => ({
      unit,
      active: unit !== 102,
      vote: unit === 401 ? { inFavor: true, votedAt: '2026-12-02T18:05:00.000Z' } : null,
    })),
    can: {
      edit: false,
      publish: false,
      withdraw: false,
      update: false,
      vote: true,
      apply: false,
      unapply: false,
    },
    ...overrides,
  };
}

describe('reforms', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('wait in the home for an owner’s vote, which is confirmed before it is cast', async () => {
    let voted = false;
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/reforms/pending': () =>
        Response.json(
          voted
            ? []
            : [
                {
                  id: ID,
                  kind: 'HOUSE_RULES',
                  title: 'Ruido el fin de semana',
                  closesOn: '2026-12-17',
                },
              ],
        ),
      [`GET /api/reforms/${ID}`]: () =>
        Response.json(
          voted
            ? reform({
                can: {
                  edit: false,
                  publish: false,
                  withdraw: false,
                  update: false,
                  vote: false,
                  apply: false,
                  unapply: false,
                },
              })
            : reform(),
        ),
      [`POST /api/reforms/${ID}/votes`]: () => {
        voted = true;
        return Response.json(reform());
      },
    });
    renderApp('/');

    const pending = await screen.findByRole('region', { name: 'Pendientes' });
    await userEvent.click(
      within(pending).getByRole('link', {
        name: 'Votar la reforma «Ruido el fin de semana», hasta el 17 de diciembre de 2026',
      }),
    );

    expect(
      await screen.findByRole('heading', { name: /Ruido el fin de semana/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Se aprueba con 6 de los 10 deptos a favor/)).toBeInTheDocument();
    // What changes, word by word, against the version in force.
    const changes = screen.getByRole('region', { name: 'Cambios contra la versión 1' });
    const added = within(changes).getAllByText((_, element) => element?.tagName === 'INS');
    expect(added.map((part) => part.textContent)).toEqual(['[agregado: la]', '[agregado: 1]']);
    const votes = screen.getByRole('region', { name: 'Votos' });
    expect(within(votes).getByRole('row', { name: /^401/ })).toHaveTextContent(
      'A favor, el 2 de diciembre de 2026',
    );
    expect(within(votes).getByRole('row', { name: /^102/ })).toHaveTextContent(
      'Inactivo: cuenta como no aprobado',
    );

    await userEvent.click(screen.getByRole('button', { name: 'A favor' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('Votar es firmar: no se puede cambiar.');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Sí, a favor' }));

    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.callsTo(`POST /api/reforms/${ID}/votes`)[0]?.body).toEqual({ inFavor: true });
    expect(
      await screen.findByRole('heading', { name: /Ruido el fin de semana/ }),
    ).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'A favor' })).toBeNull());
  });

  it('are proposed by the shift administrator from the document, as a draft, then published', async () => {
    let state: 'none' | 'draft' | 'voting' = 'none';
    const draft = () =>
      reform({
        status: state === 'draft' ? 'DRAFT' : 'VOTING',
        publishedAt: state === 'draft' ? null : '2026-12-02T18:00:00.000Z',
        closesOn: state === 'draft' ? null : '2026-12-17',
        majority: state === 'draft' ? null : 6,
        votes: [],
        can: {
          edit: state === 'draft',
          publish: state === 'draft',
          withdraw: true,
          update: false,
          vote: false,
          apply: false,
          unapply: false,
        },
      });
    const list = (): ReformsResponse => ({
      canPropose: true,
      reforms: state === 'none' ? [] : [draft()],
    });
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner401),
      'GET /api/documents/HOUSE_RULES': () => Response.json(rules),
      'GET /api/documents/HOUSE_RULES/reforms': () => Response.json(list()),
      'POST /api/documents/HOUSE_RULES/reforms': () => {
        state = 'draft';
        return Response.json(draft(), { status: 201 });
      },
      [`GET /api/reforms/${ID}`]: () => Response.json(draft()),
      [`POST /api/reforms/${ID}/publish`]: () => {
        state = 'voting';
        return Response.json(draft());
      },
    });
    renderApp('/rules/house-rules');

    const reforms = await screen.findByRole('region', { name: 'Reformas' });
    expect(await within(reforms).findByText('Todavía no hay reformas.')).toBeInTheDocument();
    await userEvent.click(within(reforms).getByRole('button', { name: 'Proponer reforma' }));
    const form = await screen.findByRole('dialog');
    // It starts from the text in force.
    expect(within(form).getByLabelText('Texto nuevo')).toHaveValue(base);
    await userEvent.type(within(form).getByLabelText('Título'), 'Ruido el fin de semana');
    await userEvent.type(within(form).getByLabelText('Por qué se propone'), 'Lo pidieron.');
    await userEvent.clear(within(form).getByLabelText('Texto nuevo'));
    await userEvent.type(within(form).getByLabelText('Texto nuevo'), proposed);
    await userEvent.click(within(form).getByRole('button', { name: 'Comparar' }));
    const compared = within(form).getByRole('region', { name: 'Cambios contra la vigente' });
    const removed = within(compared).getAllByText((_, element) => element?.tagName === 'DEL');
    expect(removed.map((part) => part.textContent)).toEqual(['[quitado: las]', '[quitado: 2]']);
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar borrador' }));

    expect(
      await screen.findByText(/Es un borrador: solo lo ve quien lo propuso/),
    ).toBeInTheDocument();
    expect(api.callsTo('POST /api/documents/HOUSE_RULES/reforms')[0]?.body).toEqual({
      title: 'Ruido el fin de semana',
      reason: 'Lo pidieron.',
      text: proposed,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Sí, publicar' }));

    expect(await screen.findByText(/Se vota hasta el 17 de diciembre de 2026/)).toBeInTheDocument();
    expect(api.callsTo(`POST /api/reforms/${ID}/publish`)).toHaveLength(1);
  });

  it('show an outdated one to its proposer with the way to update it', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner401),
      [`GET /api/reforms/${ID}`]: () =>
        Response.json(
          reform({
            status: 'OUTDATED',
            can: {
              edit: false,
              publish: false,
              withdraw: true,
              update: true,
              vote: false,
              apply: false,
              unapply: false,
            },
          }),
        ),
    });
    renderApp(`/rules/house-rules/reforms/${ID}`);

    expect(
      await screen.findByText(/Otra reforma se aprobó antes: esta parte de un texto/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Actualizar a la versión vigente' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retirar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'A favor' })).toBeNull();
  });

  it('wait, approved, for the shift administrator to apply them from the month they choose', async () => {
    let applied = false;
    const fee = () =>
      reform({
        target: 'PARAMETER',
        kind: null,
        baseVersion: null,
        text: null,
        baseText: null,
        parameter: 'maintenanceFee',
        value: 75000,
        appliesFrom: '2027-01',
        appliedFrom: applied ? '2027-02' : null,
        currentValue: 70000,
        title: 'Cuota a $750',
        status: 'APPROVED',
        can: {
          edit: false,
          publish: false,
          withdraw: false,
          update: false,
          vote: false,
          apply: !applied,
          unapply: applied,
        },
      });
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner401),
      'GET /api/reforms/to-apply': () =>
        Response.json(applied ? [] : [{ id: ID, title: 'Cuota a $750', appliesFrom: '2027-01' }]),
      [`GET /api/reforms/${ID}`]: () => Response.json(fee()),
      [`POST /api/reforms/${ID}/apply`]: () => {
        applied = true;
        return Response.json(fee());
      },
    });
    renderApp('/');

    const pending = await screen.findByRole('region', { name: 'Pendientes' });
    await userEvent.click(within(pending).getByRole('link', { name: 'Aplicar «Cuota a $750»' }));
    expect(
      await screen.findByText(/Lo aplica quien lleva la administración, desde enero 2027/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    const form = await screen.findByRole('dialog');
    const from = within(form).getByLabelText('Desde');
    expect(from).toHaveValue('2027-01');
    await userEvent.clear(from);
    await userEvent.type(from, '2027-02');
    await userEvent.click(within(form).getByRole('button', { name: 'Aplicar' }));

    expect(await screen.findByText('Se aprobó y aplica desde febrero 2027.')).toBeInTheDocument();
    expect(api.callsTo(`POST /api/reforms/${ID}/apply`)[0]?.body).toEqual({ from: '2027-02' });
    expect(screen.getByRole('button', { name: 'Deshacer la aplicación' })).toBeInTheDocument();
  });
});
