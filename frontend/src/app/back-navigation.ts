/**
 * Where "Atrás" leads when there is no earlier screen of the app to return to (the page was
 * opened from a link or reloaded). Null on the screens the bottom bar opens, which have no
 * "Atrás".
 */
export function parentOf(pathname: string, currentMonth: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (['/', '/book', '/shifts', '/audit', '/more'].includes(path)) return null;
  if (path === `/book/${currentMonth}`) return null;
  if (path.startsWith('/book/')) return '/history';
  if (path === '/history') return '/book';
  if (path.startsWith('/history/')) return '/history';
  if (
    ['/notices', '/accounts', '/account', '/admin', '/tools', '/parameters', '/rules'].includes(
      path,
    )
  ) {
    return '/more';
  }
  if (path.startsWith('/accounts/')) return '/accounts';
  if (path.startsWith('/account/')) return '/account';
  if (path.startsWith('/admin/')) return '/admin';
  if (path.startsWith('/tools/')) return '/tools';
  if (path.startsWith('/shifts/')) return '/shifts';
  if (path.startsWith('/parameters/')) return '/parameters';
  const reform = /^\/rules\/([^/]+)\/reforms\//.exec(path);
  if (reform) return `/rules/${reform[1]}`;
  if (path.startsWith('/rules/')) return '/rules';
  return '/';
}
