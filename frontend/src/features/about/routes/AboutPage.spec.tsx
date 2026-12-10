import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, sessionFor, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

describe('Acerca de DepAdmin', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('says who made it, its version, its license and where its code is', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/health': () =>
        Response.json({
          status: 'ok',
          version: '1.9.0',
          uptimeSeconds: 60,
          timestamp: '2026-12-02T12:00:00.000Z',
        }),
    });
    renderApp('/about');

    expect(await screen.findByRole('heading', { name: 'DepAdmin 1.9.0' })).toBeInTheDocument();
    expect(screen.getByText('Hecho en México por Osiel Hernández.')).toBeInTheDocument();
    const code = screen.getByRole('link', { name: /Código fuente en GitHub/ });
    expect(code).toHaveAttribute('href', 'https://github.com/OssprO/depadmin');
    expect(code).toHaveAttribute('target', '_blank');
    expect(code).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: /Manual técnico en PDF/ })).toHaveAttribute(
      'href',
      'https://github.com/OssprO/depadmin/blob/main/docs/manual-tecnico.pdf',
    );
    expect(screen.getByRole('link', { name: /Licencia MIT/ })).toHaveAttribute(
      'href',
      'https://github.com/OssprO/depadmin/blob/main/LICENSE',
    );
    expect(screen.getByRole('link', { name: 'Aviso de privacidad' })).toHaveAttribute(
      'href',
      '/legal/privacy',
    );
    expect(screen.getByRole('link', { name: 'Términos de uso' })).toHaveAttribute(
      'href',
      '/legal/terms',
    );
    // A reader reaches it too, and «Atrás» leads to «Más».
    expect(screen.getByRole('button', { name: 'Atrás' })).toBeInTheDocument();
  });

  it('is at the foot of «Más», with «Hecho en México»', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/notices': () => Response.json({ canPublish: false, notices: [], unread: 0 }),
    });
    renderApp('/more');

    const foot = (await screen.findByText(/Hecho en México/)).closest('p')!;
    expect(within(foot).getByRole('link', { name: 'DepAdmin' })).toHaveAttribute('href', '/about');
    expect(screen.getByRole('region', { name: 'Tu cuenta' })).toHaveTextContent(
      'Acerca deDepAdmin: versión, autor y código fuente',
    );
  });
});
