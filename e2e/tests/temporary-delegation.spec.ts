import { type APIRequestContext, expect, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';

// A temporary delegation of the administration (phase 35, ADR-0045), end to end: whoever
// holds the shift the day the suite runs asks another depto to cover; that depto's owner
// finds the request in «Pendientes», accepts it and records a row in the book. It runs after
// books.spec, which opens the month.

const PASSWORD = 'la contraseña de la cobertura';

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function accessTokenOf(request: APIRequestContext, username: string, password: string) {
  const login = await request.post('/api/auth/login', { data: { username, password } });
  expect(login.ok(), await login.text()).toBe(true);
  return ((await login.json()) as { accessToken: string }).accessToken;
}

/** An owner's account with `PASSWORD`, through a reset by the superadmin; its token. */
async function givenOwner(request: APIRequestContext, admin: string, username: string) {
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
  return accessTokenOf(request, username, PASSWORD);
}

interface View {
  today: string;
  current: { id: string; state: string } | null;
}

test('the depto asked accepts in «Pendientes» and then writes the book', async ({
  page,
  request,
}) => {
  const admin = await accessTokenOf(request, SUPERADMIN.username, SUPERADMIN.password);
  const shift = (await (
    await request.get('/api/shifts/current', { headers: bearer(admin) })
  ).json()) as { current: { responsibleUnits: number[] } };
  const administrator = String(shift.current.responsibleUnits[0]);
  const delegate = ['102', '101', '201'].find((unit) => unit !== administrator) ?? '102';
  const owner = await givenOwner(request, admin, administrator);
  await givenOwner(request, admin, delegate);

  // A retry finds the first attempt's delegation: it is taken back first.
  const view = async () =>
    (await (
      await request.get('/api/shifts/temporary-delegation', { headers: bearer(owner) })
    ).json()) as View;
  const before = await view();
  if (before.current) {
    const step = before.current.state === 'PENDING' ? 'withdraw' : 'end';
    await request.post(`/api/shifts/temporary-delegations/${before.current.id}/${step}`, {
      headers: bearer(owner),
    });
  }
  const asked = await request.post('/api/shifts/temporary-delegations', {
    headers: bearer(owner),
    data: { delegateUnit: Number(delegate), startsOn: before.today, endsOn: null },
  });
  expect(asked.status(), await asked.text()).toBe(204);

  await page.goto('/login');
  await page.getByLabel('Usuario').fill(delegate);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const pending = page.getByRole('region', { name: 'Pendientes' });
  await expect(pending).toContainText(`Depto ${administrator} te pide cubrir la administración`);
  await pending.getByRole('button', { name: 'Aceptar' }).click();
  await expect(page.getByRole('region', { name: 'Cobertura temporal' })).toContainText(
    `Lo cubre Depto ${delegate}`,
  );

  // Covering, it writes this month's book.
  const description = `Cobertura ${Date.now()}`;
  await page.getByRole('link', { name: 'Libro', exact: true }).click();
  await page.getByRole('button', { name: /Agregar/ }).click();
  await page.getByRole('dialog').getByText('Otro egreso').click();
  await page.getByLabel('Importe ($)').fill('10');
  await page.getByLabel('Descripción').fill(description);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText(description)).toBeVisible();

  // The administrator takes it back, so the rest of the suite finds the shift as it was.
  const after = await view();
  const ended = await request.post(
    `/api/shifts/temporary-delegations/${after.current?.id ?? ''}/end`,
    { headers: bearer(owner) },
  );
  expect(ended.status()).toBe(204);
});
