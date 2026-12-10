import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, type Locator, type Page, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { emailTo, linkIn } from '../support/mailbox.js';

// Takes the guide's screenshots (frontend/src/features/help/), which `pnpm manuals` then
// prints in the user manual. It walks each step with the button names the guide quotes, so
// a renamed button fails here instead of leaving the guide wrong.
//
// Written against whatever month it runs in, on a fresh stack, in the order the building
// lives it:
// 1. The superadmin, before the books start: the history, the start, the opening load; then
//    the accounts, the deptos, the palettes and the terms of use.
// 2. Last month's shift, recorded by the superadmin (who can always write it): payments,
//    files, garbage, cleaning and its closing. Those screenshots are cropped to the card or
//    form, which the shift administrator sees the same.
// 3. Depto 401, from its first sign-in: what an owner reads.
// 4. Whoever holds this month's shift (401 itself, or another owner): what only the shift
//    administrator does.
// 5. A read-only account, and a forgotten password.

const HELP = fileURLToPath(new URL('../../frontend/public/help/', import.meta.url));
const OWNER = { username: '401', password: 'la casa del 401' };
const OWNER_EMAIL = 'depto401@ejemplo.mx';
/** Whoever administers this month, when it is not 401. */
const HOLDER_PASSWORD = 'mi turno en el edificio';
const READER = { username: 'inquilino.302', password: 'rento el 302 hace años' };
/** Another device of 401's, for «Sesiones abiertas». */
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** The day in the building, as "YYYY-MM-DD", some days from today. */
function dayFromToday(days: number): string {
  const day = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(day);
}

const NOTICE = {
  title: 'Corte de agua el jueves',
  body: 'El jueves de 9 a 14 no habrá agua por la reparación de la bomba.\nLlenen sus tinacos el miércoles.',
  // In a week: a notice that is over soon, as most are.
  expiresOn: dayFromToday(7),
};

/** A made-up neighbor, for the agenda and the deptos' owners. */
const CONTACT = { name: 'Laura Gómez', phone: '55 1234 5678', note: 'Dueña' };

/** A short house rules for the guide's building, with no one's name. */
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

/** Sample terms and privacy notice: the real ones are in docs/legal/, for the lawyer. */
const TERMS = [
  '## Qué es DepAdmin',
  'La app con la que el edificio lleva su administración: el libro de cada mes, los turnos y las cuentas de cada depto.',
  '',
  '## Tu cuenta',
  '- Es personal: no compartas tu contraseña.',
  '- Lo que anotas queda en la bitácora, con tu cuenta.',
].join('\n');
const PRIVACY = [
  '## Qué datos guarda',
  'Tu usuario, tu correo si lo agregas, y lo que anotas en los libros.',
  '',
  '## Para qué',
  'Solo para la administración del edificio.',
].join('\n');

/** The current month in the building, as "YYYY-MM". */
const buildingMonth = () => dayFromToday(0).slice(0, 7);

function addMonths(month: string, count: number): string {
  const [year = 0, number = 0] = month.split('-').map(Number);
  const index = year * 12 + number - 1 + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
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

/** A card of the screen, by its title. */
const card = (page: Page, title: string) =>
  page.locator('[data-slot="card"]').filter({ has: page.getByText(title, { exact: true }) });

/** An API session: its bearer token's headers. */
async function apiLogin(
  request: APIRequestContext,
  account: { username: string; password: string },
  userAgent?: string,
) {
  const login = await request.post('/api/auth/login', {
    data: account,
    ...(userAgent && { headers: { 'User-Agent': userAgent } }),
  });
  expect(login.ok(), await login.text()).toBe(true);
  const { accessToken } = (await login.json()) as { accessToken: string };
  return { Authorization: `Bearer ${accessToken}` };
}

/** The superadmin's API, to set up a building with a few months of life. */
async function adminApi(request: APIRequestContext) {
  const headers = await apiLogin(request, SUPERADMIN);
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
    /** A temporary password for a user, as «Restablecer» gives it. */
    resetPassword: async (username: string) => {
      const users = (await (await request.get('/api/users', { headers })).json()) as {
        id: string;
        username: string;
      }[];
      const id = users.find((user) => user.username === username)?.id ?? '';
      const { temporaryPassword } = (await send('POST', `/api/users/${id}/password-reset`)) as {
        temporaryPassword: string;
      };
      return temporaryPassword;
    },
  };
}

/** Signs in with the login screen; the guide's screens show what follows. */
async function signIn(page: Page, account: { username: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(account.username);
  await page.getByLabel('Contraseña').fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

async function signOut(page: Page) {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
}

/** A first sign-in: the temporary password, then one's own, then «Acepto». */
async function firstSignIn(
  page: Page,
  username: string,
  temporaryPassword: string,
  password: string,
  shots: { signIn?: string; choose?: string; terms?: string } = {},
) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill(temporaryPassword);
  if (shots.signIn) await shoot(page.locator('main [data-slot="card"]'), shots.signIn);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await expect(page.getByRole('heading', { name: 'Elige tu contraseña' })).toBeVisible();
  await page.getByLabel('Contraseña temporal').fill(temporaryPassword);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(password);
  await page.getByLabel('Repite la nueva contraseña').fill(password);
  if (shots.choose) await shoot(page.locator('main'), shots.choose);
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Términos de uso y aviso de privacidad' }),
  ).toBeVisible();
  if (shots.terms) await shoot(page, shots.terms);
  await page.getByRole('button', { name: 'Acepto', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Hola, / })).toBeVisible();
}

/**
 * A receipt's verification code, as the QR carries it (backend
 * reports/application/receipt-fingerprint.ts): what the payment records, hashed.
 */
function receiptCode(payment: {
  receiptNumber: number;
  unit: number | null;
  date: string;
  amount: number;
  paymentMethod: string | null;
  description: string | null;
}): string {
  const statement = JSON.stringify([
    'depadmin-receipt-v1',
    payment.receiptNumber,
    payment.unit,
    payment.date,
    payment.amount,
    payment.paymentMethod,
    payment.description,
  ]);
  return createHash('sha256').update(statement).digest('base64url');
}

test.describe.configure({ mode: 'serial' });

test('takes the screenshots, step by step', async ({ page, request }) => {
  await rm(HELP, { recursive: true, force: true }).catch(() => undefined);
  const thisMonth = buildingMonth();
  const lastMonth = addMonths(thisMonth, -1);
  const api = await adminApi(request);

  // 1. The superadmin, before anything is recorded.
  await signIn(page, SUPERADMIN);
  await expect(page.getByRole('heading', { level: 1, name: /^Hola, / })).toBeVisible();
  await page.goto('/admin/history');
  const history = card(page, 'Importar el historial');
  await expect(history.getByLabel('Archivo')).toBeVisible();
  await shoot(history, 'history-import');

  // The books start last month, which is over, so every one of its days can be recorded.
  await page.goto('/admin/start');
  await page.getByLabel('Primer mes').fill(lastMonth);
  await page.getByLabel('Efectivo en caja al empezar ($)').fill('18247.02');
  await page.getByLabel('Efectivo en caja al empezar ($)').blur();
  await shoot(card(page, 'Desde dónde empiezan las cuentas'), 'books-start');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado.')).toBeVisible();
  // 302 owed two months when the books started (phase 23's opening load).
  await api.send('PUT', '/api/opening-balances/302', {
    debts: [
      { month: addMonths(lastMonth, -2), type: 'MAINTENANCE_FEE', amount: pesos(700) },
      { month: addMonths(lastMonth, -1), type: 'MAINTENANCE_FEE', amount: pesos(700) },
    ],
    credit: 0,
  });
  await page.goto('/admin/opening');
  await expect(page.getByText(/debía \$1,400\.00/)).toBeVisible();
  await shoot(page, 'opening');

  // A building that started last month: payments, cleaning and an expense in both months.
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

  // The accounts: a read-only one for 302's tenant, until a date.
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Nuevo usuario de solo lectura' }).click();
  const newReader = page.getByRole('dialog');
  await newReader.getByLabel('Usuario').fill(READER.username);
  await newReader.getByLabel('Depto').selectOption('302');
  await newReader.getByLabel('Vence').fill(dayFromToday(180));
  await newReader.getByLabel('Vence').blur();
  await shoot(newReader, 'new-reader');
  await newReader.getByRole('button', { name: 'Crear usuario' }).click();
  const readerPassword = (await newReader.locator('.select-all').innerText()).trim();
  await newReader.getByRole('button', { name: 'Listo' }).click();
  await expect(newReader).toBeHidden();
  await expect(page.getByText(READER.username)).toBeVisible();
  await shoot(page, 'users');

  // The deptos: 401's owner, by name.
  await page.goto('/admin/units');
  await page.getByRole('button', { name: 'Propietario del Depto 401' }).click();
  const owner = page.getByRole('dialog');
  await owner.getByLabel('Nombre').fill(CONTACT.name);
  await owner.getByRole('button', { name: 'Guardar' }).click();
  await expect(owner).toBeHidden();
  await expect(page.getByText(CONTACT.name)).toBeVisible();
  await shoot(page, 'units');

  // A palette for next December, which does not color today's screenshots.
  const december = `${Number(thisMonth.slice(0, 4)) + 1}-12`;
  await page.goto('/admin/palettes');
  await page.getByLabel('Paleta', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Desde', { exact: true }).fill(`${december}-01`);
  await page.getByLabel('Hasta', { exact: true }).fill(`${december}-31`);
  await page.getByRole('button', { name: 'Programar', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Quitar / })).toBeVisible();
  await shoot(page, 'palettes');

  // The terms of use and the privacy notice: every account accepts them from here on.
  await page.goto('/admin/legal');
  await page.getByRole('button', { name: 'Publicar', exact: true }).first().click();
  const terms = page.getByRole('dialog');
  await terms.getByLabel('Texto').fill(TERMS);
  await shoot(terms, 'legal-publish');
  await terms.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(terms).toBeHidden();
  await api.send('POST', '/api/legal/documents/PRIVACY_NOTICE/versions', {
    text: PRIVACY,
    summary: 'Primera versión',
  });

  // 2. Last month's shift, by the superadmin.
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
  // Only the superadmin reopens a month.
  const closed = page.getByRole('region', { name: 'Mes cerrado' });
  await expect(closed.getByRole('button', { name: 'Reabrir el mes' })).toBeVisible();
  await shoot(closed, 'reopen');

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

  // The house rules, transcribed by the superadmin as they are on paper.
  await api.send('PUT', '/api/documents/HOUSE_RULES/initial', HOUSE_RULES);
  await signOut(page);

  // 3. Depto 401, from its first sign-in with the temporary password the superadmin gave.
  const phone = page;
  await firstSignIn(phone, OWNER.username, await api.resetPassword('401'), OWNER.password, {
    signIn: 'sign-in',
    choose: 'choose-password',
    terms: 'accept-terms',
  });
  await expect(phone.getByRole('heading', { name: 'Hola, Depto 401' })).toBeVisible();
  await expect(phone.getByRole('region', { name: 'Caja' })).toBeVisible();
  await expect(phone.getByRole('region', { name: 'Tu depto' })).toBeVisible();
  await expect(phone.getByRole('region', { name: 'Cobranza' })).toBeVisible();
  await shoot(phone, 'home');
  await shoot(phone.getByRole('region', { name: 'Tu depto' }), 'my-unit');
  await shoot(phone.getByRole('region', { name: 'Caja' }), 'cash');
  const currentShift = card(phone, 'Turno actual');
  await expect(currentShift).toBeVisible();
  await shoot(currentShift, 'current-shift');

  await phone.getByRole('link', { name: 'Más' }).click();
  await expect(phone.getByRole('heading', { level: 1, name: 'Más' })).toBeVisible();
  await shoot(phone, 'more');

  // 401 also signed in on a computer, for «Sesiones abiertas».
  await apiLogin(request, OWNER, WINDOWS_CHROME);
  await phone
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Mi cuenta' })
    .click();
  await expect(phone.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  await shoot(phone, 'my-account');
  const sessions = phone.getByRole('region', { name: 'Sesiones abiertas' });
  await expect(sessions.getByText('Este dispositivo')).toBeVisible();
  await expect(sessions.getByText(/Windows/)).toBeVisible();
  await shoot(sessions, 'sessions');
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
  const topics = card(phone, 'Correos que recibo');
  await expect(topics.getByText('Avisos del edificio')).toBeVisible();
  await shoot(topics, 'email-topics');

  await phone.getByRole('link', { name: 'Libro' }).click();
  const month = phone.getByRole('region', { name: 'El mes' });
  await expect(month.getByText('Saldo actual')).toBeVisible();
  await shoot(month.locator('> *').first(), 'month-summary');
  await shoot(phone.getByRole('region', { name: 'Movimientos' }), 'movements');
  await shoot(phone.getByRole('search', { name: 'Filtrar movimientos' }), 'filters');
  await phone.getByRole('button', { name: 'Calendario' }).click();
  await shoot(phone.getByRole('region', { name: 'Calendario del mes' }), 'book-calendar');
  await phone.getByRole('button', { name: 'Calendario' }).click();
  await shoot(phone.getByRole('button', { name: 'Descargar PDF' }).locator('..'), 'report-pdf');
  await phone.getByRole('link', { name: 'Todos los meses' }).click();
  await expect(
    phone.getByRole('list', { name: 'Meses' }).getByRole('listitem').nth(1),
  ).toContainText('Cerrado');
  await shoot(phone, 'all-months');
  const range = phone.getByRole('region', { name: 'Balance de varios meses' });
  await expect(range.getByRole('button', { name: /Descargar PDF/ })).toBeVisible();
  await shoot(range, 'report-range');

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
  const payments = card(phone, 'Pagos');
  await expect(payments.getByText(/^Folio /).first()).toBeVisible();
  await shoot(payments, 'my-documents');

  // A notice for everyone, new on 401's home.
  await api.send('POST', '/api/notices', NOTICE);
  await phone.getByRole('link', { name: 'Inicio' }).click();
  const newNotice = phone.getByRole('region', { name: 'Aviso nuevo' });
  await expect(newNotice).toContainText(NOTICE.title);
  await shoot(newNotice, 'notices-home');
  await newNotice.getByRole('link').click();
  await expect(phone.getByRole('article', { name: `${NOTICE.title} Nuevo` })).toBeVisible();

  // The house rules, as 401 reads them.
  await phone.getByRole('link', { name: 'Más' }).click();
  await phone.getByRole('link', { name: /^Reglamento Reglamento interno/ }).click();
  await phone.getByRole('link', { name: /^Reglamento interno/ }).click();
  await expect(phone.getByRole('navigation', { name: 'Índice' })).toBeVisible();
  await shoot(phone, 'rules');

  await phone.goto('/parameters');
  const fee = phone.getByRole('region', { name: 'Cuota de mantenimiento' });
  await expect(fee).toContainText('$700.00');
  await shoot(fee.locator('..'), 'parameters');

  await phone.goto('/audit');
  await expect(phone.getByRole('heading', { level: 1, name: 'Bitácora' })).toBeVisible();
  await expect(phone.getByText('Cargando…')).toHaveCount(0);
  await shoot(phone, 'audit');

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

  // 4. Whoever holds this month's shift: 401 itself, or another owner signing in.
  const shift = (await api.get('/api/shifts/current')) as {
    current: { responsibleUnits: number[] };
  };
  const holder = String(shift.current.responsibleUnits[0]);
  const holderAccount =
    holder === OWNER.username ? OWNER : { username: holder, password: HOLDER_PASSWORD };
  if (holder !== OWNER.username) {
    await signOut(phone);
    await firstSignIn(phone, holder, await api.resetPassword(holder), HOLDER_PASSWORD);
  }

  // 401's contact in the agenda, added by the shift administrator (phase 34).
  const added = await request.post('/api/contacts/units', {
    headers: await apiLogin(request, holderAccount),
    data: { unit: 401, email: null, ...CONTACT },
  });
  expect(added.ok(), await added.text()).toBe(true);

  // A payment of this month, and its receipt issued.
  await phone.goto(`/book/${thisMonth}`);
  await phone.getByRole('button', { name: /Pago Depto 501/ }).click();
  const issue = phone.getByRole('region', { name: 'Recibo' });
  await expect(issue.getByRole('button', { name: 'Emitir recibo' })).toBeVisible();
  await shoot(issue, 'receipt-issue');
  await issue.getByRole('button', { name: 'Emitir recibo' }).click();
  await issue.getByRole('button', { name: 'Sí, emitir' }).click();
  await expect(issue.getByText(/Emitido:/)).toBeVisible();
  await phone.keyboard.press('Escape');

  // What its QR code opens, without a session.
  const report = (await api.get(`/api/months/${thisMonth}`)) as {
    movements: {
      category: string;
      unit: number | null;
      receiptNumber: number | null;
      date: string;
      amount: number;
      paymentMethod: string | null;
      description: string | null;
    }[];
  };
  const paid = report.movements.find(
    (movement) => movement.category === 'UNIT_PAYMENT' && movement.unit === 501,
  )!;
  await phone.goto(
    `/verificar/${paid.receiptNumber}/${receiptCode({ ...paid, receiptNumber: paid.receiptNumber! })}`,
  );
  await expect(phone.getByText('Recibo auténtico')).toBeVisible();
  await shoot(phone.locator('main [data-slot="card"]'), 'verify');

  // A reform of the house rules: drafted, published, and up for a vote.
  await phone.goto('/rules');
  await phone.getByRole('link', { name: /^Reglamento interno/ }).click();
  await phone.getByRole('button', { name: 'Proponer reforma' }).click();
  const reform = phone.getByRole('dialog');
  await reform.getByLabel('Título').fill('Mascotas en el elevador');
  await reform
    .getByLabel('Por qué se propone')
    .fill('Lo acordado en la junta de vecinos de este mes.');
  await reform
    .getByLabel('Texto nuevo')
    .fill(`${HOUSE_RULES.text}\n- Las mascotas suben y bajan con correa.`);
  await shoot(reform, 'reform-draft');
  await reform.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(reform).toBeHidden();
  await phone.getByRole('button', { name: 'Publicar', exact: true }).click();
  await phone.getByRole('button', { name: 'Sí, publicar' }).click();
  const vote = phone.getByRole('region', { name: 'Tu voto' });
  await expect(vote.getByRole('button', { name: 'A favor' })).toBeVisible();
  await shoot(phone, 'reform-vote');

  // A change of the fee, as drafted (not saved).
  await phone.goto('/parameters');
  await phone.getByRole('button', { name: 'Proponer cambio' }).click();
  const change = phone.getByRole('dialog');
  await change.getByLabel('Importe nuevo ($)').fill('750');
  await change.getByLabel('Desde').fill(addMonths(thisMonth, 2));
  await change.getByLabel('Título').fill('Cuota de $750');
  await change
    .getByLabel('Por qué se propone')
    .fill('Subieron la luz y el agua de las áreas comunes.');
  await shoot(change, 'parameter-draft');
  await phone.keyboard.press('Escape');
  await expect(change).toBeHidden();

  // Asking another owner to cover a few days (not sent): only an owner who can sign in may.
  await api.resetPassword(holder === '302' ? '301' : '302');
  await phone.goto('/shifts');
  await phone.getByRole('button', { name: 'Pedir que me cubran' }).click();
  const cover = phone.getByRole('dialog');
  await cover.getByLabel('Quién te cubre').selectOption({ index: 1 });
  await cover.getByLabel('Hasta', { exact: true }).fill(dayFromToday(3));
  await cover.getByLabel('Hasta', { exact: true }).blur();
  await shoot(cover, 'request-cover');
  await phone.keyboard.press('Escape');
  await expect(cover).toBeHidden();

  // What waits for the shift administrator: the reform to vote, the garbage to confirm.
  await phone.getByRole('link', { name: 'Inicio' }).click();
  const pending = phone.getByRole('region', { name: 'Pendientes' });
  await expect(pending).toContainText('Votar la reforma «Mascotas en el elevador»');
  await shoot(pending, 'pending');

  // 401's agenda, with its contact.
  if (holder !== OWNER.username) {
    await signOut(phone);
    await signIn(phone, OWNER);
  }
  await phone.goto('/contacts');
  const contactCard = phone.getByRole('region', { name: 'Depto 401' });
  await expect(contactCard).toContainText(CONTACT.name);
  await shoot(contactCard, 'contacts');
  await signOut(phone);

  // 5. 302's tenant, read-only: the book without «Agregar».
  await firstSignIn(phone, READER.username, readerPassword, READER.password);
  await phone.getByRole('link', { name: 'Libro' }).click();
  await expect(phone.getByText('Saldo actual')).toBeVisible();
  await expect(phone.getByRole('button', { name: /Agregar/ })).toHaveCount(0);
  await shoot(phone, 'read-only');
  await signOut(phone);

  // A forgotten password, recovered from the email.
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
