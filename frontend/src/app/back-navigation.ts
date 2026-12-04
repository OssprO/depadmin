/**
 * Where "Atrás" leads when there is no earlier screen of the app to return to (the page was
 * opened from a link or reloaded). Null on the screens the bottom bar opens, which have no
 * "Atrás".
 */
export function parentOf(pathname: string, currentMonth: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  // The bottom bar's screens (phase 40): Inicio, Libro, Turnos, Mi cuenta and Más.
  if (['/', '/book', '/shifts', '/account', '/more'].includes(path)) return null;
  if (path === `/book/${currentMonth}`) return null;
  if (path.startsWith('/book/')) return '/history';
  if (path === '/history') return '/book';
  if (path.startsWith('/history/')) return '/history';
  if (
    [
      '/notices',
      '/accounts',
      '/audit',
      '/admin',
      '/tools',
      '/parameters',
      '/contacts',
      '/rules',
      '/about',
    ].includes(path)
  ) {
    return '/more';
  }
  if (path.startsWith('/accounts/')) return '/accounts';
  if (path.startsWith('/account/')) return '/account';
  // «Más» lists each of the superadmin's screens since phase 40.
  if (path.startsWith('/admin/')) return '/more';
  if (path.startsWith('/tools/')) return '/tools';
  if (path.startsWith('/shifts/')) return '/shifts';
  if (path.startsWith('/parameters/')) return '/parameters';
  const reform = /^\/rules\/([^/]+)\/reforms\//.exec(path);
  if (reform) return `/rules/${reform[1]}`;
  if (path.startsWith('/rules/')) return '/rules';
  return '/';
}
