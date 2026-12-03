import type { LegalDocumentResponse, LegalVersion } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, problem, superadmin, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const version = (number: number, text: string, summary: string): LegalVersion => ({
  document: 'PRIVACY_NOTICE',
  number,
  text,
  summary,
  publishedAt: `2026-12-0${number + 2}T18:00:00.000Z`,
});
const first = version(1, '## Datos\nGuardamos tu usuario.', 'Primera versión');
const second = version(2, '## Datos\nGuardamos tu usuario y tu correo.', 'El correo');

const anonymous = { 'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID') };

describe('the legal documents, public', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('are read without a session, with every version', async () => {
    const api = fakeApi({
      ...anonymous,
      'GET /api/legal/documents/PRIVACY_NOTICE': () =>
        Response.json({
          document: 'PRIVACY_NOTICE',
          current: second,
          versions: [second, first],
        } satisfies LegalDocumentResponse),
      'GET /api/legal/documents/PRIVACY_NOTICE/versions/1': () => Response.json(first),
    });
    renderApp('/legal/privacy');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidad' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Guardamos tu usuario y tu correo.')).toBeInTheDocument();
    expect(screen.getByText(/Versión 2 · publicada el 4 de diciembre de 2026/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'términos de uso' })).toHaveAttribute(
      'href',
      '/legal/terms',
    );

    const versions = screen.getByRole('list');
    expect(within(versions).getByText('Vigente')).toBeInTheDocument();
    await userEvent.click(within(versions).getByRole('link', { name: 'Versión 1' }));

    expect(await screen.findByText('Guardamos tu usuario.')).toBeInTheDocument();
    expect(screen.getByText(/Esta versión ya no está vigente/)).toBeInTheDocument();
    expect(api.callsTo('GET /api/legal/documents/PRIVACY_NOTICE/versions/1')).toHaveLength(1);
  });

  it('say so before they are published', async () => {
    fakeApi({
      ...anonymous,
      'GET /api/legal/documents/TERMS_OF_USE': () =>
        Response.json({ document: 'TERMS_OF_USE', current: null, versions: [] }),
    });
    renderApp('/legal/terms');

    expect(await screen.findByText('Todavía no se publica.')).toBeInTheDocument();
  });

  it('are linked from the login', async () => {
    fakeApi({
      ...anonymous,
      'GET /api/auth/password-recovery': () => Response.json({ available: false }),
    });
    renderApp('/login');

    const links = await screen.findByRole('navigation', { name: 'Documentos legales' });
    expect(within(links).getByRole('link', { name: 'Términos de uso' })).toHaveAttribute(
      'href',
      '/legal/terms',
    );
    expect(within(links).getByRole('link', { name: 'Aviso de privacidad' })).toHaveAttribute(
      'href',
      '/legal/privacy',
    );
  });

  it('answer an unknown document with «not found»', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(superadmin) });
    renderApp('/legal/cookies');
    expect(await screen.findByText(/no existe/i)).toBeInTheDocument();
  });
});
