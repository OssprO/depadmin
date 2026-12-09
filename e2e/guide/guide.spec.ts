import { readdir, rm } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, type Locator, type Page, test } from '@playwright/test';
import { BASE_URL, SUPERADMIN } from '../support/accounts.js';
import { emailTo, linkIn } from '../support/mailbox.js';

// Takes the guide's screenshots and prints it to a PDF (frontend/src/features/help/).
// It walks each step with the button names the guide quotes, so a renamed button fails
// here instead of leaving the guide wrong.
//
// Written against whatever month it runs in. The books start last month, which is over, so
// every one of its days can be recorded and it can be closed. The steps that write go
// through the superadmin, who can always write it; their screenshots are cropped to the
// card or form, which owners see the same. The rest is depto 401, as an owner sees it.

const HELP = fileURLToPath(new URL('../../frontend/public/help/', import.meta.url));
const PDF = fileURLToPath(new URL('../../frontend/public/guia-depadmin.pdf', import.meta.url));
const OWNER = { username: '401', password: 'la casa del 401' };
const OWNER_EMAIL = 'depto401@ejemplo.mx';

/** In a week: a notice that is over soon, as most are. */
function inAWeek(): string {
  const day = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(day);
}

const NOTICE = {
  title: 'Corte de agua el jueves',
  body: 'El jueves de 9 a 14 no habrá agua por la reparación de la bomba.\nLlenen sus tinacos el miércoles.',
  expiresOn: inAWeek(),
};

test.describe.configure({ mode: 'serial' });

/** A short house rules for the guide's building, with no one's name. */
/** A made-up neighbor, for the agenda's screenshots. */
const CONTACT = { name: 'Laura Gómez', phone: '55 1234 5678', note: 'Dueña' };

const HOUSE_RULES = {
  text: [
    '## Áreas comunes',
    '- Las escaleras, la entrada, los pasillos y las áreas verdes son de uso común.',
    '- No se dejan cajas, bolsas ni bicicletas en las áreas comunes.',
    '',
    '## Ruido',
    '- De lunes a jueves, ruido moderado hasta las 22:00 h.',
    '- Viernes, hasta las 24:00 h; sábado y domingo, hasta las 2:00 h.',
    '',
    '## Mascotas',
    '- Cada vecino cuida que su mascota no moleste a nadie.',
    '- Quien ensucia las áreas comunes, limpia.',
  ].join('\n'),
  effectiveFrom: '2023-01-14',
  reason: 'Minuta de la reunión del 14 de enero de 2023',
};

/** The current month in the building, as "YYYY-MM". */
function buildingMonth(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' })
    .format(new Date())
    .slice(0, 7);
}

function previousMonth(month: string): string {
  const [year = 0, number = 0] = month.split('-').map(Number);
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`;
}

const pesos = (amount: number) => Math.round(amount * 100);

/** What floats over the page on the phone: the bottom bar and the book's «Agregar». */
const FLOATING = 'nav[aria-label="Principal"], button[aria-keyshortcuts="N"]';

/**
 * Saves a screenshot for the guide: the whole phone screen, or one card or form of it, which
 * what floats over the page must not cover.
 */
async function shoot(target: Page | Locator, name: string): Promise<void> {
  await target.screenshot({
    path: `${HELP}${name}.png`,
    animations: 'disabled',
    caret: 'hide',
    ...('page' in target && { style: `${FLOATING} { visibility: hidden; }` }),
  });
}

/** The superadmin's API, to set up a building with a few months of life. */
async function adminApi(request: APIRequestContext) {
  const login = await request.post('/api/auth/login', { data: SUPERADMIN });
  expect(login.ok()).toBe(true);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${accessToken}` };
  const send = async (method: 'POST' | 'PUT', url: string, data?: unknown) => {
    const response = await request.fetch(url, { method, headers, data });
    const body = await response.text();
    expect(response.ok(), `${method} ${url}: ${body}`).toBe(true);
    return (body ? JSON.parse(body) : null) as unknown;
  };
  return {
    send,
    get: async (url: string) => (await request.get(url, { headers })).json() as Promise<unknown>,
    movement: (row: {
      date: string;
      category: 'UNIT_PAYMENT' | 'OTHER_INCOME' | 'CLEANING' | 'OTHER_EXPENSE';
      amount: number;
      unit?: number;
      description?: string;
    }) =>
      send('POST', '/api/movements', {
        unit: null,
        description: null,
        week: null,
        ...row,
        amount: pesos(row.amount),
      }),
  };
}

/**
 * Adds 401's contact to the agenda as whoever holds the shift the day the guide runs: 401
 * itself (with its password by then), or another owner, through a password reset.
 */
async function addContactTo401(request: APIRequestContext) {
  const api = await adminApi(request);
  const shift = (await api.get('/api/shifts/current')) as {
    current: { responsibleUnits: number[] };
  };
  const unit = String(shift.current.responsibleUnits[0]);
  let password = OWNER.password;
  if (unit !== OWNER.username) {
    const users = (await api.get('/api/users')) as { id: string; username: string }[];
    const id = users.find((user) => user.username === unit)?.id ?? '';
    ({ temporaryPassword: password } = (await api.send(
      'POST',
      `/api/users/${id}/password-reset`,
    )) as { temporaryPassword: string });
  }
  const login = await request.post('/api/auth/login', { data: { username: unit, password } });
  expect(login.ok()).toBe(true);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const added = await request.post('/api/contacts/units', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { unit: 401, email: null, ...CONTACT },
  });
  expect(added.ok(), await added.text()).toBe(true);
}

test('takes the screenshots, step by step', async ({ page, request }) => {
  await rm(HELP, { recursive: true, force: true }).catch(() => undefined);
  const thisMonth = buildingMonth();
  const lastMonth = previousMonth(thisMonth);

  // A building that started last month: payments, cleaning and an expense in both months.
  const api = await adminApi(request);
  await api.send('PUT', '/api/reporting-start', {
    month: lastMonth,
    openingBalance: pesos(18247.02),
  });
  await api.send('POST', `/api/months/${thisMonth}/open`);
  for (const [day, unit] of [
    ['03', 501],
    ['04', 401],
    ['06', 302],
    ['10', 202],
    ['12', 101],
  ] as const) {
    await api.movement({
      date: `${lastMonth}-${day}`,
      category: 'UNIT_PAYMENT',
      amount: 700,
      unit,
    });
  }
  await api.movement({ date: `${lastMonth}-08`, category: 'CLEANING', amount: 270 });
  await api.movement({
    date: `${lastMonth}-15`,
    category: 'OTHER_EXPENSE',
    amount: 185,
    description: 'Focos para el pasillo',
  });
  for (const unit of [501, 402]) {
    await api.movement({ date: `${thisMonth}-01`, category: 'UNIT_PAYMENT', amount: 700, unit });
  }
  await api.movement({ date: `${thisMonth}-01`, category: 'CLEANING', amount: 270 });

  // Depto 401 gets a temporary password from the superadmin.
  const users = (await api.get('/api/users')) as { id: string; unit: number | null }[];
  const owner = users.find((user) => user.unit === 401)!;
  const { temporaryPassword } = (await api.send(
    'POST',
    `/api/users/${owner.id}/password-reset`,
  )) as { temporaryPassword: string };

  // The turn's steps, on last month, by the superadmin.
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('link', { name: 'Libro' }).click();
  await page.getByLabel('Mes anterior').click();
  await expect(page.getByText('Saldo actual')).toBeVisible();

  await page.getByRole('button', { name: /Agregar/ }).click();
  const form = page.getByRole('dialog');
  await form.getByText('Pago de depto').click();
  await form.getByLabel('Depto', { exact: true }).selectOption('402');
  await expect(form.getByLabel('Importe ($)')).toHaveValue('700');
  await shoot(form, 'payment');
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('button', { name: /Pago Depto 402/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();

  // A row's files (ADR-0036): a receipt the browser draws, so the shot shows a real one.
  await page.getByRole('button', { name: /Pago Depto 402/ }).click();
  const files = page.getByRole('region', { name: 'Comprobantes' });
  const receipt = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 800;
    const draw = canvas.getContext('2d')!;
    draw.fillStyle = '#fbfaf5';
    draw.fillRect(0, 0, 600, 800);
    draw.fillStyle = '#222';
    draw.font = 'bold 44px monospace';
    draw.fillText('RECIBO', 220, 100);
    draw.font = '30px monospace';
    ['Depto 402', 'Cuota de mantenimiento', '', 'TOTAL         $700.00'].forEach((line, i) =>
      draw.fillText(line, 60, 220 + i * 70),
    );
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByTestId('attachment-file').setInputFiles({
    name: 'recibo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(receipt, 'base64'),
  });
  await expect(
    files.getByRole('button', { name: 'Ver «recibo.png»' }).locator('img'),
  ).toBeVisible();
  await shoot(files, 'attachments');
  await page.keyboard.press('Escape');
  await expect(files).toBeHidden();

  const garbage = page.getByRole('region', { name: 'Basura por confirmar' });
  await shoot(garbage, 'garbage');
  await garbage
    .getByRole('button', { name: /^Confirmar semana/ })
    .first()
    .click();

  await page
    .getByRole('region', { name: 'Limpieza por semana' })
    .getByRole('button', { name: 'Marcar visitas' })
    .click();
  const visits = page.getByRole('dialog');
  const days = visits.locator('button[aria-pressed="false"]:not([disabled])');
  await days.nth(10).click();
  await days.nth(13).click();
  await shoot(visits, 'cleaning');
  await visits.getByRole('button', { name: /^Registrar/ }).click();
  await expect(visits).toBeHidden();

  const closing = page.getByRole('region', { name: 'Cierre del mes' });
  await shoot(closing, 'close-month');
  await closing.getByRole('button', { name: 'Cerrar el mes' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText(/basura sin registrar/);
  await shoot(confirm, 'close-confirm');
  await confirm.getByRole('button', { name: 'Cerrar el mes' }).click();
  await expect(page.getByText('Cerrado', { exact: true })).toBeVisible();

  // The form of a notice, as the shift administrator sees it (not published here: 401 gets
  // one later, after the home's screenshot).
  await page.getByRole('link', { name: 'Más' }).click();
  await page.getByRole('link', { name: /^Avisos/ }).click();
  await page.getByRole('button', { name: 'Publicar aviso' }).click();
  const noticeForm = page.getByRole('dialog', { name: 'Publicar aviso' });
  await noticeForm.getByLabel('Título').fill(NOTICE.title);
  await noticeForm.getByLabel('Aviso').fill(NOTICE.body);
  await noticeForm.getByLabel(/^Vigente hasta/).fill(NOTICE.expiresOn);
  await noticeForm.getByLabel(/^Vigente hasta/).blur();
  await shoot(noticeForm, 'notice-publish');
  await page.keyboard.press('Escape');
  await expect(noticeForm).toBeHidden();

  // The rest as depto 401, from its first sign-in.
  await page.goto('/account');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  const phone = page;
  await phone.getByLabel('Usuario').fill(OWNER.username);
  await phone.getByLabel('Contraseña').fill(temporaryPassword);
  await shoot(phone.locator('main [data-slot="card"]'), 'sign-in');
  await phone.getByRole('button', { name: 'Entrar' }).click();

  await expect(phone.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
  await phone.getByLabel('Contraseña temporal').fill(temporaryPassword);
  await phone.getByLabel('Nueva contraseña', { exact: true }).fill(OWNER.password);
  await phone.getByLabel('Repite la nueva contraseña').fill(OWNER.password);
  await shoot(phone.locator('main'), 'choose-password');
  await phone.getByRole('button', { name: 'Guardar contraseña' }).click();

  await expect(phone.getByRole('heading', { name: 'Hola, Depto 401' })).toBeVisible();
  await expect(phone.getByRole('region', { name: 'Caja' })).toBeVisible();
  await expect(phone.getByRole('region', { name: 'Tu depto' })).toBeVisible();
  await expect(phone.getByRole('region', { name: 'Cobranza' })).toBeVisible();
  await shoot(phone, 'home');

  await phone
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Mi cuenta' })
    .click();
  await expect(phone.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  await shoot(phone, 'my-account');
  await phone.getByRole('link', { name: 'Cambiar contraseña' }).click();
  await expect(phone.getByLabel('Contraseña actual')).toBeVisible();
  await shoot(phone.locator('main'), 'change-password');

  // Its email, confirmed from the link in Mailpit.
  await phone.goto('/account');
  await phone.getByRole('button', { name: 'Agregar correo' }).click();
  const emailForm = phone.getByRole('dialog');
  await emailForm.getByLabel('Correo', { exact: true }).fill(OWNER_EMAIL);
  await shoot(emailForm, 'email-add');
  await emailForm.getByRole('button', { name: 'Guardar y enviar el enlace' }).click();
  await expect(emailForm).toBeHidden();
  const confirmation = await emailTo(OWNER_EMAIL, 'Confirma tu correo en DepAdmin');
  expect(confirmation.html).toContain('Confirmar mi correo');
  await phone.goto(linkIn(confirmation));
  await expect(phone.getByText(/quedó confirmado/)).toBeVisible();
  await phone.getByRole('link', { name: 'Ir a Mi cuenta' }).click();
  const emailCard = phone
    .locator('[data-slot="card"]')
    .filter({ has: phone.getByRole('heading', { name: 'Correo', exact: true }) });
  await expect(emailCard.getByText('Confirmado')).toBeVisible();
  await shoot(emailCard, 'email-confirmed');

  await phone.getByRole('link', { name: 'Libro' }).click();
  const month = phone.getByRole('region', { name: 'El mes' });
  await expect(month.getByText('Saldo actual')).toBeVisible();
  await shoot(month.locator('> *').first(), 'month-summary');
  await shoot(phone.getByRole('region', { name: 'Movimientos' }), 'movements');
  await phone.getByRole('button', { name: 'Calendario' }).click();
  await shoot(phone.getByRole('region', { name: 'Calendario del mes' }), 'book-calendar');
  await phone.getByRole('button', { name: 'Calendario' }).click();
  await shoot(phone.getByRole('button', { name: 'Descargar PDF' }).locator('..'), 'report-pdf');
  await phone.getByRole('link', { name: 'Todos los meses' }).click();
  await expect(
    phone.getByRole('list', { name: 'Meses' }).getByRole('listitem').nth(1),
  ).toContainText('Cerrado');
  await shoot(phone, 'all-months');

  await phone.getByRole('link', { name: /Resumen del año/ }).click();
  await expect(phone.getByRole('group', { name: 'Totales' })).toBeVisible();
  await shoot(phone, 'summary');
  await phone.getByText('Ver las cifras').click();
  await shoot(phone.getByRole('region', { name: 'Mes por mes' }), 'summary-months');
  await shoot(phone.getByRole('region', { name: 'Cuotas cobradas' }), 'summary-fees');

  await phone.getByRole('link', { name: 'Turnos' }).click();
  await expect(phone.getByRole('list', { name: 'Ciclo de turnos' })).toBeVisible();
  await shoot(phone, 'shifts');
  await phone.getByRole('link', { name: 'Calendario de actividades' }).click();
  await expect(phone.getByRole('table')).toBeVisible();
  await shoot(phone, 'activity-calendar');

  await phone.getByRole('link', { name: 'Más' }).click();
  await phone.getByRole('link', { name: /Estados de cuenta/ }).click();
  await expect(phone.getByRole('link', { name: /Depto 401 \(tú\)/ })).toBeVisible();
  await shoot(phone, 'accounts');
  await phone.getByRole('link', { name: /Depto 401 \(tú\)/ }).click();
  await expect(phone.getByRole('heading', { name: 'Depto 401' })).toBeVisible();
  await expect(phone.getByText('Cargos')).toBeVisible();
  await shoot(phone, 'statement');

  // A notice for everyone, new on 401's home.
  await api.send('POST', '/api/notices', NOTICE);
  await phone.getByRole('link', { name: 'Inicio' }).click();
  const newNotice = phone.getByRole('region', { name: 'Aviso nuevo' });
  await expect(newNotice).toContainText(NOTICE.title);
  await shoot(newNotice, 'notices-home');
  await newNotice.getByRole('link').click();
  await expect(phone.getByRole('article', { name: `${NOTICE.title} Nuevo` })).toBeVisible();

  // The house rules, transcribed by the superadmin and read by 401.
  await api.send('PUT', '/api/documents/HOUSE_RULES/initial', HOUSE_RULES);
  await phone.getByRole('link', { name: 'Más' }).click();
  await phone.getByRole('link', { name: /^Reglamento Reglamento interno/ }).click();
  await phone.getByRole('link', { name: /^Reglamento interno/ }).click();
  await expect(phone.getByRole('navigation', { name: 'Índice' })).toBeVisible();
  await shoot(phone, 'rules');

  // The agenda, as 401 reads it, with a contact the shift administrator added (phase 34).
  await addContactTo401(request);
  await phone.getByRole('link', { name: 'Más' }).click();
  await phone.getByRole('link', { name: /^Agenda/ }).click();
  const contactCard = phone.getByRole('region', { name: 'Depto 401' });
  await expect(contactCard).toContainText(CONTACT.name);
  await shoot(contactCard, 'contacts');

  // The cash counter, with 401's own account, squared with the book (phase 38): $21,000 in
  // bills, and the rest in the account.
  await phone.goto('/tools/cash');
  const book = phone.getByText('Caja según el libro').locator('..');
  await expect(book).toContainText('$');
  const cash = Math.round(Number((await book.innerText()).replace(/[^\d.]/g, '')) * 100);
  await phone.getByLabel('Billetes de $1,000').fill('15');
  await phone.getByLabel('Billetes de $500').fill('8');
  await phone.getByLabel('Billetes de $200').fill('10');
  await phone.getByLabel('Importe en tu cuenta ($)').fill(((cash - 2_100_000) / 100).toFixed(2));
  const counted = book.locator('xpath=ancestor::*[@data-slot="card"][1]');
  await expect(counted).toContainText('Cuadra');
  await shoot(counted, 'cash-count');

  // A forgotten password, recovered from the email.
  await phone.goto('/account');
  await phone.getByRole('button', { name: 'Cerrar sesión' }).click();
  await phone.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
  // The screen loads apart: until it shows, «Usuario» is still the login's field.
  await expect(phone.getByRole('heading', { name: 'Recuperar tu contraseña' })).toBeVisible();
  await phone.getByLabel('Usuario').fill(OWNER.username);
  await shoot(phone.locator('main [data-slot="card"]'), 'forgot-password');
  await phone.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(phone.getByRole('status')).toBeVisible();
  const recovery = await emailTo(OWNER_EMAIL, 'Recupera tu contraseña de DepAdmin');
  expect(recovery.html).toContain('Elegir una contraseña nueva');
  await phone.goto(linkIn(recovery));
  await phone.getByLabel('Nueva contraseña', { exact: true }).fill(OWNER.password);
  await phone.getByLabel('Repite la nueva contraseña').fill(OWNER.password);
  await shoot(phone.locator('main [data-slot="card"]'), 'reset-password');
  await phone.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(phone.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
});

test('prints the guide to a PDF', async ({ browser }) => {
  // A plain browser, not a phone: the page is laid out for a sheet of paper.
  const context = await browser.newContext({
    baseURL: BASE_URL,
    colorScheme: 'light',
    locale: 'es-MX',
  });
  const page = await context.newPage();
  // `vite preview` serves the build, which has the screenshots of before: the new ones.
  const taken = new Set(await readdir(HELP));
  await page.route('**/help/*.png', async (route) => {
    const name = basename(new URL(route.request().url()).pathname);
    if (taken.has(name)) await route.fulfill({ path: `${HELP}${name}` });
    else await route.fulfill({ status: 404 });
  });
  await page.emulateMedia({ media: 'print' });
  await page.goto('/help/print');
  await expect(page.getByRole('heading', { level: 1, name: 'Guía de DepAdmin' })).toBeVisible();
  await page.waitForFunction(
    () =>
      [...document.images].every((image) => image.complete && image.naturalWidth > 0) &&
      document.fonts.status === 'loaded',
  );
  await page.pdf({
    path: PDF,
    format: 'Letter',
    printBackground: true,
    margin: { top: '1.5cm', bottom: '1.5cm', left: '1.8cm', right: '1.8cm' },
  });
  await context.close();
});
