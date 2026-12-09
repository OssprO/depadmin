import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';

// Each role end to end (phase 43, docs/AUDITORIA-ETAPA-4.md F-01): a read-only user, an
// owner without the shift, the shift administrator and the superadmin. For each, what the
// menu offers, which writes the screens offer, and which ones the API refuses. Who holds the
// shift depends on the day the suite runs; it runs after books.spec, which opens the month.

const PASSWORD = 'la contraseña de cada rol';

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function accessTokenOf(request: APIRequestContext, username: string, password: string) {
  const login = await request.post('/api/auth/login', { data: { username, password } });
  expect(login.ok(), await login.text()).toBe(true);
  return ((await login.json()) as { accessToken: string }).accessToken;
}

/** Replaces a temporary password with `PASSWORD`; the account's token. */
async function chosen(request: APIRequestContext, username: string, temporaryPassword: string) {
  const first = await accessTokenOf(request, username, temporaryPassword);
  const changed = await request.post('/api/auth/password', {
    headers: bearer(first),
    data: { currentPassword: temporaryPassword, newPassword: PASSWORD },
  });
  expect(changed.ok()).toBe(true);
  return accessTokenOf(request, username, PASSWORD);
}

interface Accounts {
  admin: string;
  /** The depto holding the shift today. */
  administrator: string;
  /** An owner whose depto has nothing to do with this month. */
  owner: string;
  reader: string;
  tokens: Record<'administrator' | 'owner' | 'reader', string>;
}

async function givenAccounts(request: APIRequestContext): Promise<Accounts> {
  const admin = await accessTokenOf(request, SUPERADMIN.username, SUPERADMIN.password);
  const shift = (await (
    await request.get('/api/shifts/current', { headers: bearer(admin) })
  ).json()) as { current: { responsibleUnits: number[] } };
  const responsible = shift.current.responsibleUnits.map(String);
  const administrator = responsible[0] ?? '501';
  const owner = ['101', '102', '201'].find((unit) => !responsible.includes(unit)) ?? '101';

  const users = (await (await request.get('/api/users', { headers: bearer(admin) })).json()) as {
    id: string;
    username: string;
  }[];
  const reset = async (username: string) => {
    const id = users.find((user) => user.username === username)?.id ?? '';
    const response = await request.post(`/api/users/${id}/password-reset`, {
      headers: bearer(admin),
    });
    expect(response.ok()).toBe(true);
    const { temporaryPassword } = (await response.json()) as { temporaryPassword: string };
    return chosen(request, username, temporaryPassword);
  };

  // Each attempt has its own reader: a retry finds the first one's still there.
  const reader = `roles.${Date.now()}`;
  const created = await request.post('/api/users', {
    headers: bearer(admin),
    data: { username: reader, unit: 302, expiresOn: null },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const { temporaryPassword } = (await created.json()) as { temporaryPassword: string };

  return {
    admin,
    administrator,
    owner,
    reader,
    tokens: {
      administrator: await reset(administrator),
      owner: await reset(owner),
      reader: await chosen(request, reader, temporaryPassword),
    },
  };
}

/** Signs in afresh: the refresh cookie of the account before goes first. */
async function signIn(page: Page, username: string, password: string) {
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/login/);
}

/** The entries «Más» lists. */
async function moreEntries(page: Page) {
  await page.goto('/more');
  await expect(page.getByRole('heading', { name: 'Más' })).toBeVisible();
  return page.getByRole('main').getByRole('link').allInnerTexts();
}

/** What the API answers the token: its status and problem code. */
async function answer(
  request: APIRequestContext,
  token: string,
  method: 'GET' | 'POST',
  url: string,
  data?: unknown,
) {
  const response = await request.fetch(url, { method, headers: bearer(token), data });
  const body = response.ok() ? null : ((await response.json()) as { code: string });
  return { status: response.status(), code: body?.code ?? null };
}

const NOTICE = { title: 'Prueba de roles', body: 'No se publica.', expiresOn: null };
const SERVICE = { name: 'Prueba de roles', contactName: null, phone: null, notes: null };

test('each role sees, and may do, what its permissions say', async ({ page, request }) => {
  const accounts = await givenAccounts(request);
  const { tokens } = accounts;

  // A read-only user: reads the books, writes nothing, never sees the agenda or Administración.
  await signIn(page, accounts.reader, PASSWORD);
  const ofReader = (await moreEntries(page)).join('\n');
  expect(ofReader).not.toMatch(/Agenda|Usuarios/);
  await page.goto('/book');
  await expect(page.getByText(/Saldo (actual|final|inicial)/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar', exact: true })).toHaveCount(0);
  await page.goto('/contacts');
  await expect(page).toHaveURL(/\/$/);
  expect(await answer(request, tokens.reader, 'POST', '/api/notices', NOTICE)).toEqual({
    status: 403,
    code: 'READ_ONLY',
  });
  expect(await answer(request, tokens.reader, 'GET', '/api/contacts')).toEqual({
    status: 403,
    code: 'OWNERS_ONLY',
  });

  // An owner without the shift: reads the agenda, writes neither the book nor a notice.
  await signIn(page, accounts.owner, PASSWORD);
  const ofOwner = (await moreEntries(page)).join('\n');
  expect(ofOwner).toMatch(/Agenda/);
  expect(ofOwner).not.toMatch(/Usuarios/);
  await page.goto('/book');
  await expect(page.getByText(/Saldo (actual|final|inicial)/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar', exact: true })).toHaveCount(0);
  await page.goto('/notices');
  await expect(page.getByRole('heading', { name: 'Avisos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publicar aviso' })).toHaveCount(0);
  expect(await answer(request, tokens.owner, 'POST', '/api/notices', NOTICE)).toEqual({
    status: 403,
    code: 'SHIFT_ADMIN_ONLY',
  });
  expect(await answer(request, tokens.owner, 'GET', '/api/users')).toEqual({
    status: 403,
    code: 'SUPERADMIN_ONLY',
  });

  // The shift administrator: writes the book, publishes notices and keeps the agenda.
  await signIn(page, accounts.administrator, PASSWORD);
  expect((await moreEntries(page)).join('\n')).not.toMatch(/Usuarios/);
  await page.goto('/book');
  await expect(page.getByRole('button', { name: /Agregar/ }).first()).toBeVisible();
  await page.goto('/notices');
  await expect(page.getByRole('button', { name: 'Publicar aviso' })).toBeVisible();
  await page.goto('/contacts');
  await expect(page.getByRole('button', { name: 'Agregar servicio' })).toBeVisible();
  expect(await answer(request, tokens.administrator, 'GET', '/api/users')).toEqual({
    status: 403,
    code: 'SUPERADMIN_ONLY',
  });

  // The superadmin: Administración and the book, but the agenda only to read.
  await signIn(page, SUPERADMIN.username, SUPERADMIN.password);
  expect((await moreEntries(page)).join('\n')).toMatch(
    /Usuarios[\s\S]*Agenda|Agenda[\s\S]*Usuarios/,
  );
  await page.goto('/book');
  await expect(page.getByRole('button', { name: /Agregar/ }).first()).toBeVisible();
  await page.goto('/contacts');
  await expect(page.getByRole('region', { name: 'Depto 101' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Agregar/ })).toHaveCount(0);
  expect(await answer(request, accounts.admin, 'POST', '/api/contacts/services', SERVICE)).toEqual({
    status: 403,
    code: 'SHIFT_ADMIN_ONLY',
  });
  expect((await answer(request, accounts.admin, 'GET', '/api/users')).status).toBe(200);
});
