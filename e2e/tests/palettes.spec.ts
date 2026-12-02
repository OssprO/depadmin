import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccessible, switchColorScheme } from '../support/accessibility.js';

// Every palette of the catalog (phase 30b) against axe, in the light and the dark theme:
// the shared contrast check proves the colors, this proves the screens wear them well.

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Today in the building, as "YYYY-MM-DD". */
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

async function adminToken(request: APIRequestContext): Promise<string> {
  const login = await request.post('/api/auth/login', { data: SUPERADMIN });
  expect(login.ok(), await login.text()).toBe(true);
  return ((await login.json()) as { accessToken: string }).accessToken;
}

async function expectAccessibleInBothThemes(page: Page, screen: string) {
  await expectAccessible(page, screen);
  await switchColorScheme(page, 'dark');
  await expectAccessible(page, `${screen} (oscuro)`);
  await switchColorScheme(page, 'light');
}

test('every palette of the catalog meets WCAG 2.1 AA, light and dark', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const token = await adminToken(request);
  await page.goto('/');
  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('region', { name: 'Caja' })).toBeVisible();

  // The catalog, as the superadmin's screen offers it (from @depadmin/shared).
  await page.goto('/admin/palettes');
  const options = page.getByLabel('Paleta').locator('option:not([value=""])');
  await expect(options.first()).toBeAttached();
  const palettes = await options.evaluateAll((all) =>
    all.map((option) => (option as HTMLOptionElement).value),
  );
  expect(palettes.length).toBeGreaterThanOrEqual(4);

  for (const palette of palettes) {
    const scheduled = await request.post('/api/appearance/palettes', {
      headers: bearer(token),
      data: { palette, from: today(), to: today() },
    });
    expect(scheduled.ok(), await scheduled.text()).toBe(true);
    const { id } = (await scheduled.json()) as { id: string };

    await page.goto('/');
    await expect(page.locator(`html[data-palette="${palette}"]`)).toBeAttached();
    await expect(page.getByRole('region', { name: 'Caja' })).toBeVisible();
    await expectAccessibleInBothThemes(page, `inicio, ${palette}`);
    await page.goto('/shifts');
    await expect(page.getByRole('list', { name: 'Ciclo de turnos' })).toBeVisible();
    await expectAccessibleInBothThemes(page, `turnos, ${palette}`);

    const removed = await request.delete(`/api/appearance/palettes/${id}`, {
      headers: bearer(token),
    });
    expect(removed.status()).toBe(204);
  }

  // Back to the usual colors once none is scheduled.
  await page.goto('/');
  await expect(page.locator('html[data-palette]')).toHaveCount(0);
});

test('the superadmin schedules a palette from its screen', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('region', { name: 'Caja' })).toBeVisible();
  await page.goto('/admin/palettes');

  const form = page.getByRole('region', { name: 'Programar una paleta' });
  await form.getByLabel('Paleta').selectOption({ label: 'Día de muertos' });
  await form.getByRole('button', { name: 'Programar' }).click();
  const list = page.getByRole('region', { name: 'Programadas' });
  await expect(list.getByText('Día de muertos')).toBeVisible();
  await expect(list.getByText('Hoy')).toBeVisible();
  await expectAccessible(page, 'paletas');

  // It shows from the next screen on, for everyone.
  await page.goto('/');
  await expect(page.locator('html[data-palette="muertos"]')).toBeAttached();
  await page.goto('/admin/palettes');
  await list.getByRole('button', { name: 'Quitar Día de muertos' }).click();
  await expect(list.getByText('Ninguna')).toBeVisible();
});
