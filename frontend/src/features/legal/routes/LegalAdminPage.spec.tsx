import type {
  LegalAcceptancesResponse,
  LegalDocumentResponse,
  LegalVersion,
} from '@depadmin/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, sessionFor, superadmin } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const terms1: LegalVersion = {
  document: 'TERMS_OF_USE',
  number: 1,
  text: '## Uso\n- Solo para los vecinos.',
  summary: 'Primera versión',
  publishedAt: '2026-12-03T18:00:00.000Z',
};

const acceptances: LegalAcceptancesResponse = {
  current: { TERMS_OF_USE: 1, PRIVACY_NOTICE: null },
  accounts: [
    {
      userId: '0b9d8f5e-7c2a-4f4e-9d6b-3f1e2a7c5b10',
      username: '501',
      role: 'OWNER',
      unit: 501,
      disabled: false,
      accepted: {
        TERMS_OF_USE: { number: 1, acceptedAt: '2026-12-03T19:00:00.000Z' },
        PRIVACY_NOTICE: null,
      },
    },
    {
      userId: '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b10',
      username: '502',
      role: 'OWNER',
      unit: 502,
      disabled: false,
      accepted: { TERMS_OF_USE: null, PRIVACY_NOTICE: null },
    },
  ],
};

describe('the superadmin’s terms and privacy', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('publishes a document and shows who accepted which version', async () => {
    let privacy: LegalDocumentResponse = {
      document: 'PRIVACY_NOTICE',
      current: null,
      versions: [],
    };
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/notices': () => Response.json({ canPublish: true, notices: [], unread: 0 }),
      'GET /api/legal/documents/TERMS_OF_USE': () =>
        Response.json({ document: 'TERMS_OF_USE', current: terms1, versions: [terms1] }),
      'GET /api/legal/documents/PRIVACY_NOTICE': () => Response.json(privacy),
      'GET /api/legal/acceptances': () => Response.json(acceptances),
      'POST /api/legal/documents/PRIVACY_NOTICE/versions': ({ body }) => {
        const published = {
          ...(body as { text: string; summary: string }),
          document: 'PRIVACY_NOTICE' as const,
          number: 1,
          publishedAt: '2026-12-04T20:00:00.000Z',
        };
        privacy = { document: 'PRIVACY_NOTICE', current: published, versions: [published] };
        return Response.json(published, { status: 201 });
      },
    });
    renderApp('/admin/legal');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Términos y privacidad' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('1 de 2 cuentas activas aceptaron las versiones vigentes.', {
        exact: false,
      }),
    ).toBeInTheDocument();
    const list = screen.getByRole('list');
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('Depto 501Términos:versión 1 · 3 dic');
    expect(second).toHaveTextContent('Depto 502Términos:Pendiente');

    await userEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
    const sheet = await screen.findByRole('dialog', { name: 'Aviso de privacidad, versión 1' });
    expect(within(sheet).getByLabelText('Qué cambia')).toHaveValue('Primera versión');
    await userEvent.type(within(sheet).getByLabelText('Texto'), '## Datos{Enter}Tu usuario.');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Publicar' }));

    await waitFor(() =>
      expect(api.callsTo('POST /api/legal/documents/PRIVACY_NOTICE/versions')[0]?.body).toEqual({
        text: '## Datos\nTu usuario.',
        summary: 'Primera versión',
      }),
    );
    expect(await screen.findByText(/Versión 1, publicada el 4 de diciembre de 2026/)).toBeVisible();
  });

  it('refuses a text with parameters before sending it', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/legal/documents/TERMS_OF_USE': () =>
        Response.json({ document: 'TERMS_OF_USE', current: terms1, versions: [terms1] }),
      'GET /api/legal/documents/PRIVACY_NOTICE': () =>
        Response.json({ document: 'PRIVACY_NOTICE', current: null, versions: [] }),
      'GET /api/legal/acceptances': () => Response.json(acceptances),
    });
    renderApp('/admin/legal');

    await userEvent.click(await screen.findByRole('button', { name: 'Publicar versión nueva' }));
    const sheet = await screen.findByRole('dialog');
    const text = within(sheet).getByLabelText('Texto');
    expect(text).toHaveValue(terms1.text);
    await userEvent.clear(text);
    await userEvent.type(text, 'La cuota es {{{{cuota}}');
    await userEvent.type(within(sheet).getByLabelText('Qué cambia'), 'Cuota');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Publicar' }));

    expect(await within(sheet).findByText('Este texto no lleva {{parámetros}}')).toBeVisible();
    expect(api.callsTo('POST /api/legal/documents/TERMS_OF_USE/versions')).toHaveLength(0);
  });
});
