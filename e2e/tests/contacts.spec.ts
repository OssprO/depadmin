import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccessible } from '../support/accessibility.js';

// The agenda (phase 34), end to end: whoever holds the shift the day the suite runs adds a
// contact to a depto, with «Llamar» and «WhatsApp», and the audit log hides its phone; a
// read-only user finds no agenda. Each attempt removes the contacts it added.

const PASSWORD = 'la contraseña de la agenda';

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function accessTokenOf(request: APIRequestContext, username: string, password: string) {
  const login = await request.post('/api/auth/login', { data: { username, password } });
  expect(login.ok(), await login.text()).toBe(true);
  return ((await login.json()) as { accessToken: string }).accessToken;
}

/** The account of the depto holding the shift today, with `PASSWORD`; its username. */
async function givenShiftAdministrator(request: APIRequestContext, admin: string) {
  const shift = (await (
    await request.get('/api/shifts/current', { headers: bearer(admin) })
  ).json()) as { current: { responsibleUnits: number[] } };
  const username = String(shift.current.responsibleUnits[0]);
  const users = (await (await request.get('/api/users', { headers: bearer(admin) })).json()) as {
    id: string;
    username: string;
  }[];
  const id = users.find((user) => user.username === username)?.id ?? '';
  const reset = await request.post(`/api/users/${id}/password-reset`, { headers: bearer(admin) });
  expect(reset.ok()).toBe(true);
  const { temporaryPassword } = (await reset.json()) as { temporaryPassword: string };
  const first = await accessTokenOf(request, username, temporaryPassword);
  const changed = await request.post('/api/auth/password', {
    headers: bearer(first),
    data: { currentPassword: temporaryPassword, newPassword: PASSWORD },
  });
  expect(changed.ok()).toBe(true);
  return username;
}

/** Removes the contacts named `name`, as the shift administrator: a failed attempt's too. */
async function removeContacts(request: APIRequestContext, username: string, name: string) {
  const token = await accessTokenOf(request, username, PASSWORD);
  const directory = (await (
    await request.get('/api/contacts', { headers: bearer(token) })
  ).json()) as {
    units: { contacts: { id: string; name: string }[] }[];
  };
  for (const contact of directory.units.flatMap(({ contacts }) => contacts)) {
    if (contact.name !== name) continue;
    const removed = await request.delete(`/api/contacts/units/${contact.id}`, {
      headers: bearer(token),
    });
    expect(removed.ok()).toBe(true);
  }
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/login/);
}

const NAME = 'Vecina de prueba';

test('the shift administrator keeps a depto’s contact, and its phone stays out of the log', async ({
  page,
  request,
}) => {
  const admin = await accessTokenOf(request, SUPERADMIN.username, SUPERADMIN.password);
  const administrator = await givenShiftAdministrator(request, admin);
  await removeContacts(request, administrator, NAME);

  await signIn(page, administrator, PASSWORD);
  await page.getByRole('link', { name: 'Más' }).click();
  await page.getByRole('link', { name: /Agenda/ }).click();
  await expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible();
  // The services the migration lists, waiting for their phones.
  await expect(page.getByRole('region', { name: 'Servicios' })).toContainText('Limpieza');

  const unit = page.getByRole('region', { name: 'Depto 302' });
  await unit.getByRole('button', { name: 'Agregar contacto al depto 302' }).click();
  const sheet = page.getByRole('dialog', { name: 'Contacto del depto 302' });
  await sheet.getByLabel('Nombre').fill(NAME);
  await sheet.getByLabel('Teléfono').fill('+52 55 1234 5678');
  await sheet.getByLabel('Quién es (opcional)').fill('Inquilina');
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(sheet).toBeHidden();

  await expect(unit).toContainText(`${NAME} · Inquilina`);
  await expect(unit.getByRole('link', { name: `Llamar a ${NAME}` })).toHaveAttribute(
    'href',
    'tel:+525512345678',
  );
  await expect(unit.getByRole('link', { name: `WhatsApp a ${NAME}` })).toHaveAttribute(
    'href',
    'https://wa.me/525512345678',
  );
  await expectAccessible(page, 'la agenda');

  await page.goto('/audit');
  const entry = page.getByRole('listitem').filter({ hasText: `Contacto del depto 302 · ${NAME}` });
  await expect(entry.first()).toContainText(/Teléfono:\s*\(oculto\)/);
  await expect(page.getByText('5512345678')).toHaveCount(0);

  await removeContacts(request, administrator, NAME);
});

test('a read-only user has no agenda', async ({ page, request }) => {
  const admin = await accessTokenOf(request, SUPERADMIN.username, SUPERADMIN.password);
  const username = `agenda.${Date.now()}`;
  const created = await request.post('/api/users', {
    headers: bearer(admin),
    data: { username, unit: 302, expiresOn: null },
  });
  expect(created.ok()).toBe(true);
  const { temporaryPassword } = (await created.json()) as { temporaryPassword: string };
  const first = await accessTokenOf(request, username, temporaryPassword);
  const changed = await request.post('/api/auth/password', {
    headers: bearer(first),
    data: { currentPassword: temporaryPassword, newPassword: PASSWORD },
  });
  expect(changed.ok()).toBe(true);

  const token = await accessTokenOf(request, username, PASSWORD);
  expect((await request.get('/api/contacts', { headers: bearer(token) })).status()).toBe(403);

  await signIn(page, username, PASSWORD);
  await page.getByRole('link', { name: 'Más' }).click();
  await expect(page.getByRole('link', { name: /Parámetros/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Agenda/ })).toHaveCount(0);

  await page.goto('/contacts');
  await expect(page).toHaveURL(/\/$/);
});
