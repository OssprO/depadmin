import { expect, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccessible, switchColorScheme } from '../support/accessibility.js';

// Every main screen against the WCAG 2.1 A and AA rules that axe can check automatically
// (contrast, names, landmarks, ARIA). It runs after books.spec, so the screens have data.

test('every main screen meets WCAG 2.1 AA as far as axe can tell', async ({ page }) => {
  // Two passes (light and dark) over some twenty-five screens, plus the book's calendar.
  test.setTimeout(180_000);
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await expectAccessible(page, 'login');

  // The guide is public: a visitor reads it before signing in.
  await page.getByRole('link', { name: 'Lee la guía paso a paso' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ayuda' })).toBeVisible();
  await expectAccessible(page, 'ayuda');
  await page.goto('/login');

  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('region', { name: 'Caja' })).toBeVisible();
  await expectAccessible(page, 'inicio');

  type Screen = [path: string, name: string, ready: (page: Page) => Promise<void>];
  const screens: Screen[] = [
    [
      '/book',
      'libro',
      (p) => expect(p.getByText(/Saldo (actual|final|inicial)/).first()).toBeVisible(),
    ],
    ['/history', 'histórico', (p) => expect(p.getByRole('listitem').first()).toBeVisible()],
    [
      '/history/summary',
      'resumen',
      (p) =>
        expect(
          p.getByRole('group', { name: 'Totales' }).or(p.getByRole('status')).first(),
        ).toBeVisible(),
    ],
    [
      '/shifts',
      'turnos',
      (p) => expect(p.getByRole('list', { name: 'Ciclo de turnos' })).toBeVisible(),
    ],
    [
      '/shifts/calendar',
      'calendario de actividades',
      (p) => expect(p.getByRole('table')).toBeVisible(),
    ],
    [
      '/audit',
      'bitácora',
      (p) => expect(p.getByRole('heading', { name: 'Bitácora' })).toBeVisible(),
    ],
    ['/more', 'más', (p) => expect(p.getByRole('heading', { name: 'Más' })).toBeVisible()],
    [
      '/about',
      'acerca de',
      (p) => expect(p.getByRole('link', { name: /Código fuente en GitHub/ })).toBeVisible(),
    ],
    [
      '/notices',
      'avisos',
      (p) => expect(p.getByRole('heading', { name: 'Vigentes' })).toBeVisible(),
    ],
    [
      '/rules',
      'reglamento',
      (p) => expect(p.getByRole('heading', { name: 'Reglamento' })).toBeVisible(),
    ],
    [
      '/rules/house-rules',
      'reglamento interno',
      (p) => expect(p.getByText(/Todavía no está en la app|Vigente desde/)).toBeVisible(),
    ],
    ['/accounts', 'cuentas', (p) => expect(p.getByText('Depto 101')).toBeVisible()],
    [
      '/accounts/101',
      'estado de cuenta',
      (p) => expect(p.getByRole('heading', { name: 'Depto 101' })).toBeVisible(),
    ],
    [
      '/parameters',
      'parámetros',
      (p) => expect(p.getByRole('region', { name: 'Cuota de mantenimiento' })).toBeVisible(),
    ],
    [
      '/contacts',
      'agenda',
      (p) => expect(p.getByRole('region', { name: 'Depto 101' })).toBeVisible(),
    ],
    ['/tools', 'herramientas', (p) => expect(p.getByText('Contador de efectivo')).toBeVisible()],
    [
      '/tools/cash',
      'contador de efectivo',
      (p) => expect(p.getByLabel('Billetes de $1,000')).toBeVisible(),
    ],
    [
      '/account',
      'mi cuenta',
      (p) => expect(p.getByRole('heading', { name: 'Correo', exact: true })).toBeVisible(),
    ],
    [
      '/forgot-password',
      'recuperar contraseña',
      (p) => expect(p.getByRole('button', { name: 'Enviar enlace' })).toBeVisible(),
    ],
    [
      '/reset-password#vencido',
      'nueva contraseña',
      (p) => expect(p.getByText(/Este enlace ya no sirve/)).toBeVisible(),
    ],
    ['/admin/users', 'usuarios', (p) => expect(p.getByText('501').first()).toBeVisible()],
    [
      '/admin/palettes',
      'paletas',
      (p) => expect(p.getByRole('region', { name: 'Programadas' })).toBeVisible(),
    ],
    [
      '/admin/legal',
      'términos y privacidad',
      (p) => expect(p.getByText(/Sin publicar|Versión \d/).first()).toBeVisible(),
    ],
    [
      '/legal/terms',
      'términos de uso',
      (p) => expect(p.getByRole('link', { name: 'aviso de privacidad' })).toBeVisible(),
    ],
    ['/admin/units', 'deptos', (p) => expect(p.getByText('Depto 101')).toBeVisible()],
    [
      '/admin/start',
      'inicio de la contabilidad',
      (p) => expect(p.getByLabel('Primer mes')).toBeVisible(),
    ],
    ['/admin/opening', 'carga inicial', (p) => expect(p.getByText('Depto 101')).toBeVisible()],
    [
      '/help/shift',
      'ayuda: turno',
      (p) => expect(p.getByRole('heading', { name: 'Cuando te toca el turno' })).toBeVisible(),
    ],
  ];
  for (const [path, screen, ready] of screens) {
    await page.goto(path);
    await ready(page);
    await expectAccessible(page, screen);
  }

  // The same screens with the phone in dark mode, which has its own colors: the page follows
  // the operating system's theme, so the background really changes.
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background()).not.toBe(light);
  for (const [path, screen, ready] of screens) {
    await page.goto(path);
    await ready(page);
    await expectAccessible(page, `${screen} (oscuro)`);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // A sheet over the book: the form to add a row.
  await page.goto('/book');
  await page.getByRole('button', { name: /Agregar/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectAccessible(page, 'agregar movimiento');
  await page.keyboard.press('Escape');

  // Last month's book as a calendar (books.spec recorded its rows), with a day tapped, in
  // both themes: the marks and the tapped day have colors of their own.
  await page.getByRole('link', { name: 'Mes anterior' }).click();
  await page.getByRole('button', { name: 'Calendario' }).click();
  const calendar = page.getByRole('region', { name: 'Calendario del mes' });
  await calendar.getByRole('table').getByRole('button').first().click();
  await expect(calendar.getByRole('button', { pressed: true })).toBeVisible();
  await expectAccessible(page, 'calendario del libro');
  // Switched in place, not by navigating: wait out the colors' transitions, or axe measures
  // the badges and buttons halfway through them in a fast CI.
  await switchColorScheme(page, 'dark');
  await expectAccessible(page, 'calendario del libro (oscuro)');
  await switchColorScheme(page, 'light');
  await page.getByRole('button', { name: 'Calendario' }).click();
});
