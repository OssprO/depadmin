import { expect, test } from '@playwright/test';
import { SUPERADMIN } from '../support/accounts.js';

// Written against whatever month the suite runs in: it only relies on there being a
// current period, which the dashboard and the calendar both show.

test('the superadmin delegates the current shift and cancels it', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();

  // The dashboard draws the building with the current holder highlighted.
  const building = page.getByRole('list', { name: 'Edificio' });
  await expect(building.getByRole('listitem')).toHaveCount(10);
  await expect(building.getByRole('listitem', { name: /En turno/ })).toHaveCount(1);

  await page.getByRole('link', { name: 'Turnos' }).click();
  const current = page.getByRole('region').filter({ hasText: 'Actual' });
  await current.getByRole('button', { name: 'Delegar' }).click();
  await page.getByLabel('Quién lo cubre').selectOption({ index: 1 });
  await page.getByLabel('Motivo').selectOption({ label: 'Otro acuerdo' });
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(current).toContainText(/Depto \d{3} cubre a Depto \d{3} \(otro acuerdo\)/);
  await page.getByRole('link', { name: 'Inicio' }).click();
  await expect(building.getByRole('listitem', { name: /Cubre/ })).toHaveCount(1);
  await page.getByRole('link', { name: 'Más' }).click();
  await page.getByRole('link', { name: /^Bitácora/ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Turno delegado' })).toBeVisible();

  await page.getByRole('link', { name: 'Turnos' }).click();
  await current.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Sí, cancelar' }).click();
  await expect(current).not.toContainText('cubre a');
});

test('anyone sees the month’s activities and downloads the shift schedule', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Usuario').fill(SUPERADMIN.username);
  await page.getByLabel('Contraseña').fill(SUPERADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await page.getByRole('link', { name: 'Turnos' }).click();
  // The whole cycle: ten periods from the current one.
  await expect(page.getByRole('list', { name: 'Ciclo de turnos' }).getByRole('region')).toHaveCount(
    10,
  );

  const share = page.getByRole('region', { name: 'Compartir el calendario de turnos' });
  const download = page.waitForEvent('download');
  await share.getByRole('button', { name: 'Descargar PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/^turnos-\d{4}-\d{2}-a-\d{4}-\d{2}\.pdf$/);

  await page.getByRole('link', { name: 'Calendario de actividades' }).click();
  const grid = page.getByRole('table');
  await expect(grid.locator('[aria-current="date"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(grid.locator('[aria-current="date"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ir al mes actual' }).click();
  await expect(grid.locator('[aria-current="date"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('heading', { name: 'Turnos', level: 1 })).toBeVisible();
});
