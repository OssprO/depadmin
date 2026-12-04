import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorReporter } from '@/lib/error-reporter';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, problem, sessionFor, superadmin, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const health = () =>
  Response.json({
    status: 'ok',
    version: '1.0.0',
    uptimeSeconds: 60,
    timestamp: '2026-10-13T12:00:00.000Z',
  });

describe('navigation and session', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends visitors to the login, then back to where they were going', async () => {
    fakeApi({
      'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID'),
      'POST /api/auth/login': sessionFor(superadmin),
      'GET /api/users': () => Response.json([]),
    });
    const { router } = renderApp('/admin/users');

    await userEvent.type(await screen.findByLabelText('Usuario'), 'admin');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'admin password');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('heading', { name: 'Usuarios' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/users');
  });

  it('offers «Atrás» off the bottom bar: up a level when opened directly, else back', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/users': () => Response.json([]),
      'GET /api/health': health,
    });
    const { router } = renderApp('/admin/users');

    // «Más» lists each of the superadmin's screens since phase 40.
    await userEvent.click(await screen.findByRole('button', { name: 'Atrás' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    await userEvent.click(await screen.findByRole('link', { name: /Usuarios/ }));
    await screen.findByRole('heading', { name: 'Usuarios' });
    await userEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/more'));
    // The bottom bar's own screens have none.
    await router.navigate({ to: '/more' });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Atrás' })).not.toBeInTheDocument(),
    );
  });

  it('shows every section in a side menu from a tablet up, the system at its foot', async () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: query === '(min-width: 48rem)',
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/users': () => Response.json([]),
      'GET /api/health': health,
    });
    renderApp('/admin/users');

    const menu = await screen.findByRole('navigation', { name: 'Principal' });
    // Inicio and Libro on their own, the rest under their group (phase 40).
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Inicio',
      'Libro',
      'Turnos',
      'Avisos',
      'Estados de cuenta',
      'Histórico',
      'Bitácora',
      'Reglamento',
      'Parámetros',
      'Agenda',
      'Herramientas',
      'Mi cuenta',
      'Ayuda',
      'Acerca de',
      'Usuarios',
      'Deptos',
      'Inicio de la contabilidad',
      'Carga inicial',
      'Historial',
      'Paletas',
      'Términos y privacidad',
    ]);
    expect(
      within(menu)
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual([
      'Turnos y avisos',
      'Cuentas y reportes',
      'El edificio',
      'Herramientas',
      'Tu cuenta',
      'Administración',
    ]);
    expect(screen.queryByRole('link', { name: 'Más' })).not.toBeInTheDocument();
    const status = screen.getByRole('region', { name: 'Estado del sistema' });
    expect(status.closest('aside')).toContainElement(menu);
    expect(await within(status).findByText('1.0.0')).toBeInTheDocument();
  });

  it('greets a read-only user by name and offers no administration', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/health': health,
    });
    renderApp('/account');

    expect(await screen.findByText('Solo lectura')).toBeInTheDocument();
    expect(screen.getAllByText('inquilino.302').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('link', { name: 'Más' }));
    expect(await screen.findByRole('heading', { name: 'Más' })).toBeInTheDocument();
    expect(screen.queryByText('Administración')).not.toBeInTheDocument();
    // On the phone the state of the system is at the foot of «Más».
    const status = screen.getByRole('region', { name: 'Estado del sistema' });
    expect(await within(status).findByText('1.0.0')).toBeInTheDocument();
  });

  it('explains a failed login', async () => {
    fakeApi({
      'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID'),
      'POST /api/auth/login': () => problem(401, 'INVALID_CREDENTIALS'),
    });
    renderApp('/');

    await userEvent.type(await screen.findByLabelText('Usuario'), '501');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Usuario o contraseña incorrectos.')).toBeInTheDocument();
  });

  it('validates the login form before calling the API', async () => {
    const api = fakeApi({ 'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID') });
    renderApp('/login');

    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Escribe tu usuario')).toBeInTheDocument();
    expect(api.callsTo('POST /api/auth/login')).toHaveLength(0);
  });

  it('resumes the session on reload and keeps owners out of admin screens', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(owner501), 'GET /api/health': health });
    const { router } = renderApp('/admin/users');

    expect(await screen.findByRole('heading', { name: 'Hola, Depto 501' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('link', { name: /Usuarios/ })).not.toBeInTheDocument();
  });

  it('sends a signed-in user away from the login screen', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(owner501), 'GET /api/health': health });
    const { router } = renderApp('/login');

    await screen.findByRole('heading', { name: 'Hola, Depto 501' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('requires a new password after a reset before anything else', async () => {
    const temporary = { ...owner501, mustChangePassword: true };
    fakeApi({
      'POST /api/auth/refresh': sessionFor(temporary),
      'POST /api/auth/password': sessionFor(owner501, 'after-change'),
      'GET /api/health': health,
    });
    const { router } = renderApp('/account');

    expect(await screen.findByRole('heading', { name: 'Elige tu contraseña' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Contraseña temporal'), 'abcd-efgh-jkmn-pqrs');
    await userEvent.type(screen.getByLabelText('Nueva contraseña'), 'la casa del 501');
    await userEvent.type(screen.getByLabelText('Repite la nueva contraseña'), 'la casa del 502');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText('Las contraseñas no coinciden')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Repite la nueva contraseña'));
    await userEvent.type(screen.getByLabelText('Repite la nueva contraseña'), 'la casa del 501');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));

    expect(await screen.findByRole('heading', { name: 'Hola, Depto 501' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('signs out and returns to the login, without the screens breaking on the way', async () => {
    const report = vi.spyOn(errorReporter, 'report');
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'POST /api/auth/logout': () => new Response(null, { status: 204 }),
    });
    const { router } = renderApp('/account');

    await userEvent.click(await screen.findByRole('button', { name: /Cerrar sesión/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    // Signing out on purpose: the next person starts from the home, not from «Mi cuenta».
    expect(router.state.location.search).toEqual({});
    expect(api.callsTo('POST /api/auth/logout')).toHaveLength(1);
    expect(report).not.toHaveBeenCalled();
  });

  it('sends to the login a user whose session ends while on a screen, to come back after', async () => {
    const report = vi.spyOn(errorReporter, 'report');
    fakeApi({ 'POST /api/auth/refresh': sessionFor(owner501) });
    const { router, session } = renderApp('/account');
    expect(await screen.findByRole('heading', { name: 'Mi cuenta' })).toBeInTheDocument();

    // The refresh cookie expired or was revoked: the next refresh answers 401.
    fakeApi({ 'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID') });
    await session.refresh();

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toEqual({ redirect: '/account' });
    expect(report).not.toHaveBeenCalled();
  });

  it('offers a retry when the server cannot be reached on load', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderApp('/');

    expect(await screen.findByText(/No se pudo contactar al servidor/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reintentar/ })).toBeInTheDocument();
  });

  it('keeps Inicio, Libro, Turnos and Mi cuenta in the bottom bar, and the notices on «Más»', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/health': health,
      'GET /api/notices': () => Response.json({ canPublish: false, notices: [], unread: 2 }),
    });
    renderApp('/account');

    const bar = await screen.findByRole('navigation', { name: 'Principal' });
    expect(
      within(bar)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/', '/book', '/shifts', '/account', '/more']);
    expect(await within(bar).findByRole('link', { name: /Más.*2 avisos/ })).toBeInTheDocument();
    // Mi cuenta is a tab: no «Atrás» there.
    expect(screen.queryByRole('button', { name: 'Atrás' })).not.toBeInTheDocument();
  });
});
