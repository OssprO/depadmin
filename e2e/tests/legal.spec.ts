import { expect, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccessible } from '../support/accessibility.js';

// The terms of use and the privacy notice (phase 42, ADR-0042). Once published, every
// account but the superadmin accepts them before going on, so this runs after every other
// spec (its own project in playwright.config.ts).

async function signIn(page: Page, username: string, password: string) {
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function signOut(page: Page) {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
}

async function publish(page: Page, title: string, text: string, summary: string) {
  const card = page.locator('[data-slot="card"]').filter({ hasText: title }).first();
  await card.getByRole('button', { name: /^Publicar/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Texto').fill(text);
  await sheet.getByLabel('Qué cambia').fill(summary);
  await sheet.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(sheet).toBeHidden();
}

const TERMS = '## Uso\n- Solo para los vecinos del edificio.\n- No compartas los datos de otros.';
const PRIVACY = '## Datos\nGuardamos tu nombre de usuario y los pagos de tu depto.';
const PRIVACY_2 = `${PRIVACY}\n\n## Derechos ARCO\nEscribe al responsable para ejercerlos.`;

test('the terms are published, accepted before anything else, and asked again when they change', async ({
  page,
}) => {
  // Public before anything is published, linked from the login.
  await page.goto('/login');
  await page
    .getByRole('navigation', { name: 'Documentos legales' })
    .getByRole('link', { name: 'Aviso de privacidad' })
    .click();
  await expect(page.getByText('Todavía no se publica.')).toBeVisible();

  // The superadmin publishes both, and creates an accountant who has to accept them.
  await page.goto('/admin/legal');
  await signIn(page, SUPERADMIN.username, SUPERADMIN.password);
  await expect(
    page.getByRole('heading', { name: 'Términos y privacidad', level: 1 }),
  ).toBeVisible();
  await publish(page, 'Términos de uso', TERMS, 'Primera versión');
  await publish(page, 'Aviso de privacidad', PRIVACY, 'Primera versión');
  await expect(page.getByText(/Versión 1, publicada el/)).toHaveCount(2);
  await expectAccessible(page, 'términos y privacidad (superadmin)');

  await page.goto('/admin/users');
  await page.getByRole('button', { name: /Nuevo usuario de solo lectura/ }).click();
  await page.getByRole('textbox', { name: 'Usuario', exact: true }).fill('contadora');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  const temporaryPassword = (await page.getByTestId('temporary-password').textContent())!.trim();
  await page.getByRole('button', { name: 'Listo' }).click();
  await signOut(page);

  // First the password, then the terms; nothing else until accepted.
  await signIn(page, 'contadora', temporaryPassword);
  await page.getByLabel('Contraseña temporal').fill(temporaryPassword);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('la contadora revisa');
  await page.getByLabel('Repite la nueva contraseña').fill('la contadora revisa');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(
    page.getByRole('heading', { name: 'Términos de uso y aviso de privacidad', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Términos de uso' })).toContainText(
    'No compartas los datos de otros.',
  );
  await expectAccessible(page, 'aceptar los términos');
  await page.goto('/book');
  await expect(page.getByRole('button', { name: 'Acepto', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Principal' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Acepto', exact: true }).click();
  // The book asked for, with the menu back.
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: / \d{4}$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Acepto', exact: true })).toHaveCount(0);
  await signOut(page);

  // A new version of the notice: the superadmin sees who is behind.
  await signIn(page, SUPERADMIN.username, SUPERADMIN.password);
  await expect(page).not.toHaveURL(/login/);
  await page.goto('/admin/legal');
  await publish(page, 'Aviso de privacidad', PRIVACY_2, 'Se agregan los derechos ARCO');
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: 'contadora' })
      .getByText('Aceptó la 1, falta la 2'),
  ).toBeVisible();
  await page.goto('/audit');
  await expect(page.getByText('Aceptó').first()).toBeVisible();
  await signOut(page);

  // Asked again, with what changed; «No acepto» signs out.
  await signIn(page, 'contadora', 'la contadora revisa');
  await expect(page.getByRole('heading', { name: 'Aviso de privacidad', level: 1 })).toBeVisible();
  await expect(page.getByText('Se agregan los derechos ARCO')).toBeVisible();
  await expect(page.locator('ins')).toContainText('Derechos ARCO');
  await expectAccessible(page, 'aceptar una versión nueva');
  await page.getByRole('button', { name: 'No acepto' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();

  // Anyone reads every version, without a session.
  await page.goto('/legal/privacy');
  await expect(page.getByText('Escribe al responsable para ejercerlos.')).toBeVisible();
  await page.getByRole('link', { name: 'Versión 1' }).click();
  await expect(page.getByText('Esta versión ya no está vigente.')).toBeVisible();
  await expect(page.getByText('Escribe al responsable para ejercerlos.')).toHaveCount(0);
  await expectAccessible(page, 'aviso de privacidad (público)');
});
