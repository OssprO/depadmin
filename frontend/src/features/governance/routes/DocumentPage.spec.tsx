import type { DocumentVersion, DocumentVersionSummary, GoverningDocument } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, sessionFor, superadmin } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// The building's documents (ADR-0037).

const text = [
  '## Cuotas',
  '- Cada depto paga {{cuota}} al mes.',
  '- Quien no toma su turno paga {{multa}} por cada mes.',
  '',
  '## Turnos',
  'Cada depto administra dos meses, en el orden del rol.',
].join('\n');

const version = (overrides: Partial<DocumentVersion> = {}): DocumentVersion => ({
  number: 1,
  effectiveFrom: '2026-08-01',
  validUntil: null,
  reason: 'Rol de administración 2026-2028',
  origin: 'INITIAL',
  recordedAt: '2026-12-01T18:00:00.000Z',
  text,
  parameters: { cuota: 70000, limpieza: 27000, basura: 15000, multa: 50000 },
  ...overrides,
});

/** A version as the list shows it, without its text. */
const summaryOf = (v: DocumentVersion): DocumentVersionSummary => ({
  number: v.number,
  effectiveFrom: v.effectiveFrom,
  validUntil: v.validUntil,
  reason: v.reason,
  origin: v.origin,
  recordedAt: v.recordedAt,
});

const agreements = (overrides: Partial<GoverningDocument> = {}): GoverningDocument => {
  const current = version();
  return {
    kind: 'AGREEMENTS',
    current,
    versions: [summaryOf(current)],
    canSetInitial: false,
    ...overrides,
  };
};

describe('the building’s documents', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('are read by everyone from «Más», with the amounts in force and an index', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/documents/AGREEMENTS': () => Response.json(agreements()),
    });
    renderApp('/more');

    await userEvent.click(await screen.findByRole('link', { name: /Reglamento/ }));
    await userEvent.click(await screen.findByRole('link', { name: /Ley de acuerdos/ }));

    expect(await screen.findByRole('heading', { name: 'Ley de acuerdos' })).toBeInTheDocument();
    expect(
      await screen.findByText('Versión 1 · Vigente desde el 1 de agosto de 2026'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Cada depto paga/)).toHaveTextContent(
      'Cada depto paga $700.00 al mes.',
    );
    expect(screen.getByText('$500.00')).toHaveAttribute(
      'title',
      'Multa por no tomar el turno, por mes',
    );
    const index = screen.getByRole('navigation', { name: 'Índice' });
    expect(
      within(index)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Cuotas', 'Turnos']);
    expect(screen.getByRole('button', { name: /Descargar PDF/ })).toBeInTheDocument();
    // Only the superadmin transcribes.
    expect(screen.queryByRole('button', { name: /Corregir transcripción/ })).toBeNull();
  });

  it('is transcribed by the superadmin, who sees it first as everyone will', async () => {
    let saved = false;
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/documents/AGREEMENTS': () =>
        Response.json(
          saved
            ? agreements({ canSetInitial: true })
            : agreements({ current: null, versions: [], canSetInitial: true }),
        ),
      'PUT /api/documents/AGREEMENTS/initial': () => {
        saved = true;
        return Response.json(agreements({ canSetInitial: true }));
      },
    });
    renderApp('/rules/agreements');

    await userEvent.click(await screen.findByRole('button', { name: 'Capturar texto' }));
    const form = await screen.findByRole('dialog');
    await userEvent.type(within(form).getByLabelText('Texto'), 'Se paga {{{{agua}}.');
    await userEvent.type(within(form).getByLabelText('Vigente desde'), '2026-08-01');
    await userEvent.type(within(form).getByLabelText('De dónde sale'), 'Rol 2026-2028');
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(
      await within(form).findByText(
        'No existe {{agua}}. Usa {{cuota}}, {{limpieza}}, {{basura}}, {{multa}}.',
      ),
    ).toBeInTheDocument();
    expect(api.callsTo('PUT /api/documents/AGREEMENTS/initial')).toEqual([]);

    await userEvent.clear(within(form).getByLabelText('Texto'));
    await userEvent.type(within(form).getByLabelText('Texto'), '## Cuotas\n- Se paga {{{{cuota}}.');
    await userEvent.click(within(form).getByRole('button', { name: 'Vista previa' }));
    expect(within(form).getByRole('heading', { name: 'Cuotas' })).toBeInTheDocument();
    expect(within(form).getByText('[Cuota mensual]')).toBeInTheDocument();
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }));

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsTo('PUT /api/documents/AGREEMENTS/initial')[0]?.body).toEqual({
      text: '## Cuotas\n- Se paga {{cuota}}.',
      effectiveFrom: '2026-08-01',
      reason: 'Rol 2026-2028',
    });
    expect(
      await screen.findByRole('button', { name: /Corregir transcripción/ }),
    ).toBeInTheDocument();
  });

  it('keeps its earlier versions to read and compare, but prints only the one in force', async () => {
    const first = version({ validUntil: '2027-02-28' });
    const second = version({
      number: 2,
      effectiveFrom: '2027-03-01',
      reason: 'Reforma aprobada por votación',
      text: text.replace('por cada mes', 'por cada mes que no administra'),
    });
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/documents/AGREEMENTS': () =>
        Response.json(
          agreements({
            current: second,
            versions: [second, first].map(summaryOf),
          }),
        ),
      'GET /api/documents/AGREEMENTS/versions/1': () => Response.json(first),
      'GET /api/documents/AGREEMENTS/versions/2': () => Response.json(second),
    });
    renderApp('/rules/agreements');

    await userEvent.click(await screen.findByRole('button', { name: 'Versiones (2)' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Vigente del 1 de agosto de 2026 al 28 de febrero de 2027'));
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Comparar con la vigente la versión 1' }),
    );

    const compared = await within(sheet).findByRole('region', {
      name: 'Versión 1 comparada con la vigente',
    });
    const added = await within(compared).findByText((_, element) => element?.tagName === 'INS');
    expect(added).toHaveTextContent('[agregado: que no administra]');
    // A version in force says so; it is the only one with a PDF.
    expect(within(sheet).getByText('Versión 2 (vigente)')).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: /Descargar/ })).toBeNull();
  });
});
