import { type APIRequestContext, expect, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';

// The cash counter's saved state (phase 38, ADR-0049): an owner counts the box and their own
// account, compares it with the book, keeps it, finds it again after a reload and forgets
// it. Nobody else sees it, and it writes nothing to the audit log.

const PASSWORD = 'la contraseña del contador';
const OWNER = '202';

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function accessTokenOf(request: APIRequestContext, username: string, password: string) {
  const login = await request.post('/api/auth/login', { data: { username, password } });
  expect(login.ok(), await login.text()).toBe(true);
  return ((await login.json()) as { accessToken: string }).accessToken;
}

/** 202's account with `PASSWORD`, through a reset by the superadmin; its token. */
async function givenOwner(request: APIRequestContext) {
  const admin = await accessTokenOf(request, SUPERADMIN.username, SUPERADMIN.password);
  const users = (await (await request.get('/api/users', { headers: bearer(admin) })).json()) as {
    id: string;
    username: string;
  }[];
  const id = users.find((user) => user.username === OWNER)?.id ?? '';
  const reset = await request.post(`/api/users/${id}/password-reset`, { headers: bearer(admin) });
  expect(reset.ok()).toBe(true);
  const { temporaryPassword } = (await reset.json()) as { temporaryPassword: string };
  const first = await accessTokenOf(request, OWNER, temporaryPassword);
  const changed = await request.post('/api/auth/password', {
    headers: bearer(first),
    data: { currentPassword: temporaryPassword, newPassword: PASSWORD },
  });
  expect(changed.ok()).toBe(true);
  const token = await accessTokenOf(request, OWNER, PASSWORD);
  // A retry finds the first attempt's count: it starts from none.
  await request.delete('/api/tools/cash-count', { headers: bearer(token) });
  return { admin, token };
}

test('an owner keeps a count of the box and their account, private to them', async ({
  page,
  request,
}) => {
  const { admin } = await givenOwner(request);
  const auditBefore = (await (
    await request.get('/api/audit-log', { headers: bearer(admin) })
  ).json()) as { entries: { id: string }[] };

  await page.goto('/login');
  await page.getByLabel('Usuario').fill(OWNER);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/login/);
  await page.goto('/tools/cash');

  await page.getByLabel('Billetes de $500').fill('2');
  await page.getByLabel('Importe en tu cuenta ($)').fill('1234.56');
  await expect(page.getByText('Total').locator('..')).toContainText('$2,234.56');
  const difference = page.getByText('Diferencia').locator('..');
  await expect(difference).toContainText(/Cuadra|Sobran \$|Faltan \$/);

  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status')).toContainText(/Guardado el .* La caja era \$/);

  await page.reload();
  await expect(page.getByLabel('Billetes de $500')).toHaveValue('2');
  await expect(page.getByLabel('Importe en tu cuenta ($)')).toHaveValue('1234.56');
  await expect(page.getByRole('status')).toContainText(/; hoy es \$/);

  // Not the superadmin's to read, and not in the audit log.
  const theirs = (await (
    await request.get('/api/tools/cash-count', { headers: bearer(admin) })
  ).json()) as { saved: unknown };
  expect(theirs.saved).toBeNull();
  const auditAfter = (await (
    await request.get('/api/audit-log', { headers: bearer(admin) })
  ).json()) as { entries: { id: string }[] };
  expect(auditAfter.entries[0]?.id).toBe(auditBefore.entries[0]?.id);

  await page.getByRole('button', { name: 'Borrar lo guardado' }).click();
  await expect(page.getByRole('status')).toBeHidden();
  await page.reload();
  await expect(page.getByLabel('Billetes de $500')).toHaveValue('');
});
