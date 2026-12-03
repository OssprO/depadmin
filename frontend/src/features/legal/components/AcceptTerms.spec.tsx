import type { LegalVersion, TermsStatus } from '@depadmin/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, problem, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const pending501 = { ...owner501, mustAcceptTerms: true };

const version = (
  document: LegalVersion['document'],
  number: number,
  text: string,
): LegalVersion => ({
  document,
  number,
  text,
  summary: number === 1 ? 'Primera versión' : 'Se agrega el correo para los derechos ARCO',
  publishedAt: '2026-12-03T18:00:00.000Z',
});

const terms1 = version('TERMS_OF_USE', 1, '## Uso\n- Solo para los vecinos del edificio.');
const privacy1 = version('PRIVACY_NOTICE', 1, '## Datos\nGuardamos tu usuario.');
const privacy2 = version('PRIVACY_NOTICE', 2, '## Datos\nGuardamos tu usuario y tu correo.');

const home = {
  'GET /api/shifts/current': () => problem(404, 'NOT_FOUND'),
};

describe('accepting the terms', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('shows both documents instead of the screens the first time, then lets the user in', async () => {
    let accepted = false;
    const api = fakeApi({
      ...home,
      'POST /api/auth/refresh': sessionFor(pending501),
      'GET /api/legal/acceptance': () =>
        Response.json({
          pending: accepted
            ? []
            : [
                { current: terms1, accepted: null },
                { current: privacy1, accepted: null },
              ],
        } satisfies TermsStatus),
      'POST /api/legal/acceptance': () => {
        accepted = true;
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/accounts');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Términos de uso y aviso de privacidad',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Términos de uso' })).toHaveTextContent(
      'Solo para los vecinos del edificio.',
    );
    expect(screen.getByRole('region', { name: 'Aviso de privacidad' })).toHaveTextContent(
      'Guardamos tu usuario.',
    );
    expect(
      screen.getByText(/aceptas los términos de uso \(versión 1\) y el aviso de privacidad/),
    ).toBeInTheDocument();
    // Nowhere else to go: no menu, and the screen asked for is not loaded.
    expect(screen.queryByRole('navigation', { name: /principal/i })).not.toBeInTheDocument();
    expect(api.callsTo('GET /api/accounts')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Acepto' }));

    await waitFor(() =>
      expect(api.callsTo('POST /api/legal/acceptance')[0]?.body).toEqual({
        versions: [
          { document: 'TERMS_OF_USE', number: 1 },
          { document: 'PRIVACY_NOTICE', number: 1 },
        ],
      }),
    );
    // Then the screen asked for.
    await waitFor(() => expect(api.callsTo('GET /api/accounts').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Acepto' })).not.toBeInTheDocument();
  });

  it('shows what changed in a new version, and the whole text on request', async () => {
    fakeApi({
      ...home,
      'POST /api/auth/refresh': sessionFor(pending501),
      'GET /api/legal/acceptance': () =>
        Response.json({ pending: [{ current: privacy2, accepted: privacy1 }] }),
    });
    renderApp('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidad' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hay una versión nueva desde la última vez/)).toBeInTheDocument();
    expect(
      screen.getByText('Se agrega el correo para los derechos ARCO', { exact: false }),
    ).toBeInTheDocument();
    const region = screen.getByRole('region', { name: 'Aviso de privacidad' });
    expect(within(region).getByText(/agregado:/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Texto completo' }));
    expect(within(region).queryByText(/agregado:/)).not.toBeInTheDocument();
    expect(region).toHaveTextContent('Guardamos tu usuario y tu correo.');
  });

  it('asks again when a version is published meanwhile', async () => {
    let status: TermsStatus = { pending: [{ current: privacy1, accepted: null }] };
    const api = fakeApi({
      ...home,
      'POST /api/auth/refresh': sessionFor(pending501),
      'GET /api/legal/acceptance': () => Response.json(status),
      'POST /api/legal/acceptance': () => {
        status = { pending: [{ current: privacy2, accepted: null }] };
        return problem(409, 'LEGAL_VERSION_OUTDATED');
      },
    });
    renderApp('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Acepto' }));

    expect(
      await screen.findByText(/Se publicó una versión nueva mientras leías/),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/Versión 2/)).toBeInTheDocument());
    expect(api.callsTo('GET /api/legal/acceptance').length).toBeGreaterThan(1);
  });

  it('signs out with «No acepto»', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(pending501),
      'POST /api/auth/logout': () => new Response(null, { status: 204 }),
      'GET /api/legal/acceptance': () =>
        Response.json({ pending: [{ current: terms1, accepted: null }] }),
      'GET /api/auth/password-recovery': () => Response.json({ available: false }),
    });
    const { router } = renderApp('/');

    await userEvent.click(await screen.findByRole('button', { name: 'No acepto' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(api.callsTo('POST /api/auth/logout')).toHaveLength(1);
    expect(api.callsTo('POST /api/legal/acceptance')).toHaveLength(0);
  });

  it('appears when the API says a version was published while the app was open', async () => {
    let published = false;
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/notices': () =>
        published
          ? problem(403, 'TERMS_NOT_ACCEPTED')
          : Response.json({ canPublish: false, notices: [], unread: 0 }),
      'GET /api/legal/acceptance': () =>
        Response.json({ pending: [{ current: privacy2, accepted: privacy1 }] }),
    });
    const { router } = renderApp('/more');
    await screen.findByRole('heading', { name: 'Más' });

    published = true;
    await router.navigate({ to: '/notices' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidad' }),
    ).toBeInTheDocument();
  });
});
