import { devices, expect, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccountBadgeAccessible } from '../support/accessibility.js';

async function signIn(page: Page, username: string, password: string) {
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function signOut(page: Page) {
  // «Mi cuenta» is in the bottom bar since phase 40.
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Mi cuenta' })
    .click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
}

test('signs in, keeps the session across a reload and signs out', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);

  await signIn(page, SUPERADMIN.username, SUPERADMIN.password);
  await expect(page.getByRole('heading', { name: 'Hola, admin' })).toBeVisible();

  // The access token lives only in memory: the reload resumes from the refresh cookie.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hola, admin' })).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'depadmin_refresh')).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    path: '/api/auth',
  });

  await signOut(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
});

test('rejects a wrong password', async ({ page }) => {
  await page.goto('/login');
  await signIn(page, SUPERADMIN.username, 'not the password');

  await expect(page.getByText('Usuario o contraseña incorrectos.')).toBeVisible();
});

test('gives an owner access with a temporary password they must replace', async ({ page }) => {
  await page.goto('/admin/users');
  await signIn(page, SUPERADMIN.username, SUPERADMIN.password);

  const row = page.getByRole('listitem').filter({ hasText: 'Depto 501' });
  await row.getByRole('button', { name: 'Dar acceso' }).click();
  await page.getByRole('button', { name: 'Generar contraseña' }).click();
  const temporaryPassword = (await page.getByTestId('temporary-password').textContent())!.trim();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(row.getByText('Temporal')).toBeVisible();
  await signOut(page);

  await signIn(page, '501', temporaryPassword);
  await expect(page.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
  await page.getByLabel('Contraseña temporal').fill(temporaryPassword);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('la casa del 501');
  await page.getByLabel('Repite la nueva contraseña').fill('la casa del 501');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();

  await expect(page.getByRole('heading', { name: 'Hola, Depto 501' })).toBeVisible();
  await expect(
    page
      .getByRole('link', { name: 'Cuenta: Depto 501, dueño' })
      .locator('[data-slot="account-circle"]'),
  ).toHaveText('501');
  await expect(page).toHaveTitle('DepAdmin · 501');
  await expectAccountBadgeAccessible(page, 'dueño');
  // Owners have no admin tools.
  await page.getByRole('link', { name: 'Más' }).click();
  await expect(page.getByRole('link', { name: /Estados de cuenta/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Administración/ })).toHaveCount(0);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'Hola, Depto 501' })).toBeVisible();

  // Both changes are in the audit log, which owners can read too, with no password in it.
  // On the phone the audit log is in «Más» since phase 40.
  await page.getByRole('link', { name: 'Más' }).click();
  await page.getByRole('link', { name: /^Bitácora/ }).click();
  // Other specs change passwords too (email.spec's own user): these are 501's.
  const of501 = page.getByRole('listitem').filter({ hasText: 'Usuario 501' });
  const changed = of501.filter({ hasText: 'Contraseña cambiada' });
  const reset = of501.filter({ hasText: 'Contraseña temporal generada' });
  await expect(changed).toContainText('Depto 501 · Usuario 501');
  await expect(reset).toContainText('Superadmin · Usuario 501');
  await expect(page.locator('main')).not.toContainText(temporaryPassword);

  await page.getByLabel('Quién').selectOption('Superadmin');
  await expect(page).toHaveURL(/actor=superadmin/);
  await expect(changed).toHaveCount(0);
  await expect(reset).toBeVisible();
});

test('closes the session of another device from Mi cuenta, which is sent to the login at once', async ({
  page,
  browser,
}, testInfo) => {
  // Phase 33: two devices with the superadmin's account.
  const { baseURL } = testInfo.project.use;
  const other = await browser.newContext({
    ...devices['Pixel 7'],
    ...(baseURL && { baseURL }),
    locale: 'es-MX',
    timezoneId: 'America/Mexico_City',
  });
  const elsewhere = await other.newPage();
  await elsewhere.goto('/login');
  await signIn(elsewhere, SUPERADMIN.username, SUPERADMIN.password);
  await expect(elsewhere.getByRole('heading', { name: 'Hola, admin' })).toBeVisible();

  await page.goto('/account');
  await signIn(page, SUPERADMIN.username, SUPERADMIN.password);
  const sessions = page.getByRole('region', { name: 'Sesiones abiertas' });
  await expect(sessions.getByText('Este dispositivo')).toBeVisible();
  // Earlier specs left the superadmin signed in elsewhere too: the other device is the most
  // recently active of the rest, listed right after this one.
  const rows = sessions.getByRole('listitem');
  await expect(rows.first()).toContainText('Este dispositivo');
  const before = await rows.count();
  expect(before).toBeGreaterThanOrEqual(2);
  await rows.nth(1).getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(rows).toHaveCount(before - 1);

  // The other device's access token has not expired, but its session is over.
  await elsewhere
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Libro', exact: true })
    .click();
  await expect(elsewhere.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  await other.close();
});
