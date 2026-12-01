import { type APIRequestContext, expect, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccessible } from '../support/accessibility.js';

// Reforms by vote (phase 27, ADR-0038), end to end: whoever holds the shift the day the suite
// runs proposes a reform of the house rules; five owners vote through the API and the sixth
// from its home, which approves it as the next version. Each attempt has its own reform.

const PASSWORD = 'la contraseña de la votación';
const VOTERS = ['101', '102', '201', '202', '301', '302'];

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

test('an owner casts the sixth vote from the home, and the reform becomes the new version', async ({
  page,
  request,
}) => {
  const admin = await accessTokenOf(request, SUPERADMIN.username, SUPERADMIN.password);
  // The house rules need a version to reform; a retry finds it locked by the first attempt.
  const initial = await request.put('/api/documents/HOUSE_RULES/initial', {
    headers: bearer(admin),
    data: {
      text: '## Ruido\n- Sábado y domingo, hasta las 2:00.',
      effectiveFrom: '2023-01-14',
      reason: 'Minuta de la reunión del 14 de enero de 2023',
    },
  });
  expect([200, 409]).toContain(initial.status());
  const rules = (await (
    await request.get('/api/documents/HOUSE_RULES', { headers: bearer(admin) })
  ).json()) as { current: { number: number; text: string } };
  const shift = (await (
    await request.get('/api/shifts/current', { headers: bearer(admin) })
  ).json()) as { current: { responsibleUnits: number[] } };
  const proposer = String(shift.current.responsibleUnits[0]);

  const tokens = new Map<string, string>();
  for (const unit of new Set([proposer, ...VOTERS])) {
    tokens.set(unit, await givenOwner(request, admin, unit));
  }
  const title = `Reforma de prueba ${Date.now()}`;
  const proposed = await request.post('/api/documents/HOUSE_RULES/reforms', {
    headers: bearer(tokens.get(proposer) ?? ''),
    data: {
      title,
      reason: 'Una regla nueva para probar la votación.',
      text: `${rules.current.text}\n- Una regla nueva: ${title}.`,
    },
  });
  expect(proposed.status(), await proposed.text()).toBe(201);
  const { id } = (await proposed.json()) as { id: string };
  const published = await request.post(`/api/reforms/${id}/publish`, {
    headers: bearer(tokens.get(proposer) ?? ''),
  });
  expect(published.ok(), await published.text()).toBe(true);
  for (const unit of VOTERS.slice(0, 5)) {
    const voted = await request.post(`/api/reforms/${id}/votes`, {
      headers: bearer(tokens.get(unit) ?? ''),
      data: { inFavor: true },
    });
    expect(voted.ok(), await voted.text()).toBe(true);
  }

  // The sixth, from the home.
  const last = VOTERS[5] ?? '';
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(last);
  await page.getByLabel('Contraseña').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const pending = page.getByRole('region', { name: 'Pendientes' });
  await pending.getByRole('link', { name: new RegExp(`Votar la reforma «${title}»`) }).click();
  await expect(page.getByRole('heading', { name: new RegExp(title) })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Votos' })).toContainText('5 a favor');
  await expectAccessible(page, 'reforma en votación');

  await page.getByRole('button', { name: 'A favor' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Votar es firmar');
  await confirm.getByRole('button', { name: 'Sí, a favor' }).click();

  const next = rules.current.number + 1;
  await expect(page.getByText(`Se aprobó: ahora es la versión ${next}, la vigente.`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'A favor' })).toBeHidden();
  await expectAccessible(page, 'reforma aprobada');

  await page.goto('/rules/house-rules');
  await expect(page.getByText(new RegExp(`^Versión ${next} · Vigente desde`))).toBeVisible();
  await expect(page.getByText(`Una regla nueva: ${title}.`)).toBeVisible();
});
