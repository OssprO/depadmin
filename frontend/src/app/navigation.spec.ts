import { describe, expect, it } from 'vitest';
import { createQueryClient } from './query-client';
import { createAppRouter } from './router';
import { MENU_PATHS, moreFor, navigationFor, TABS } from './navigation';
import { SessionStore } from '@/lib/session';

const labels = (groups: ReturnType<typeof navigationFor>) =>
  groups.map((group) => [group.title, group.entries.map((item) => item.label)]);

describe('the menu (phase 40)', () => {
  it('puts Inicio and Libro on their own, then the groups', () => {
    expect(labels(navigationFor('OWNER'))).toEqual([
      [null, ['Inicio', 'Libro']],
      ['Turnos y avisos', ['Turnos', 'Avisos']],
      ['Cuentas y reportes', ['Estados de cuenta', 'Histórico', 'Bitácora']],
      ['El edificio', ['Reglamento', 'Parámetros', 'Agenda']],
      ['Herramientas', ['Herramientas']],
      ['Tu cuenta', ['Mi cuenta', 'Ayuda', 'Acerca de']],
    ]);
  });

  it('shows the administration to the superadmin only', () => {
    const admin = (role: Parameters<typeof navigationFor>[0]) =>
      navigationFor(role).some((group) => group.title === 'Administración');
    expect(admin('SUPERADMIN')).toBe(true);
    expect(admin('OWNER')).toBe(false);
    expect(admin('READER')).toBe(false);
  });

  it('shows the agenda to the owners and the superadmin, never to a reader (phase 34)', () => {
    const agenda = (role: Parameters<typeof navigationFor>[0]) =>
      navigationFor(role).some((group) => group.entries.some((item) => item.to === '/contacts'));
    expect(agenda('OWNER')).toBe(true);
    expect(agenda('SUPERADMIN')).toBe(true);
    expect(agenda('READER')).toBe(false);
  });

  it('keeps the most used in the bottom bar, and the rest in «Más»', () => {
    expect(TABS.map((tab) => tab.label)).toEqual(['Inicio', 'Libro', 'Turnos', 'Mi cuenta']);
    const more = moreFor('READER').flatMap((group) => group.entries.map((item) => item.to));
    expect(more).toEqual([
      '/notices',
      '/accounts',
      '/history',
      '/audit',
      '/rules',
      '/parameters',
      '/tools',
      '/help',
      '/about',
    ]);
    for (const tab of TABS) expect(more).not.toContain(tab.to);
  });

  it('opens only screens that exist', () => {
    const router = createAppRouter({
      queryClient: createQueryClient(),
      session: new SessionStore(),
    });
    const paths = new Set(
      Object.keys(router.routesByPath).map((path) => path.replace(/\/$/, '') || '/'),
    );
    for (const path of MENU_PATHS) expect(paths, path).toContain(path);
    expect(new Set(MENU_PATHS).size).toBe(MENU_PATHS.length);
  });
});
