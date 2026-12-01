import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';
import { expectAccessible } from '../support/accessibility.js';

// The building's documents (phase 26, ADR-0037): the superadmin transcribes the agreements,
// their amounts come from the rates, and the version in force is the one printed. A retry
// finds the transcription already there, and corrects it instead.

const AGREEMENTS = [
  '## Cuotas',
  '- Cada depto paga {{cuota}} al mes.',
  '- Quien no toma su turno paga {{multa}} por cada mes, además de la cuota.',
  '',
  '## Turnos',
  '- Cada depto administra dos meses, en el orden del rol.',
].join('\n');

test('the superadmin transcribes the agreements, read with the rates and printed', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Más' })
    .click();
  await page.getByRole('link', { name: /^Reglamento Reglamento interno/ }).click();
  await page.getByRole('link', { name: /^Ley de acuerdos/ }).click();
  await expect(page.getByRole('heading', { name: 'Ley de acuerdos' })).toBeVisible();

  await page.getByRole('button', { name: /Capturar texto|Corregir transcripción/ }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Texto').fill(AGREEMENTS);
  await form.getByLabel('Vigente desde').fill('2026-08-01');
  await form.getByLabel('De dónde sale').fill('Rol de administración 2026-2028');
  await form.getByRole('button', { name: 'Vista previa' }).click();
  await expect(form.getByText('[Cuota mensual]')).toBeVisible();
  await expectAccessible(page, 'capturar documento');
  await form.getByRole('button', { name: /^Guardar/ }).click();
  await expect(form).toBeHidden();

  // The fee in force fills {{cuota}}; the index leads to each section.
  await expect(page.getByText('Cada depto paga $700.00 al mes.')).toBeVisible();
  await expect(page.getByText('Versión 1 · Vigente desde el 1 de agosto de 2026')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Índice' })
    .getByRole('link', { name: 'Turnos' })
    .click();
  await expect(page.getByRole('heading', { name: 'Turnos' })).toBeInViewport();
  await expectAccessible(page, 'ley de acuerdos');

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar PDF' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('ley-de-acuerdos.pdf');
  expect((await readFile(await download.path())).subarray(0, 5).toString()).toBe('%PDF-');
});
