import { expect, test } from '@playwright/test';
import { expectAccessible } from '../support/accessibility.js';

// A receipt's QR code (phase 32, ADR-0044) leads to a public page: the web image serves it
// without a session and proxies its question to the API.

test('checks a receipt’s QR code without signing in, and does not vouch for a made-up one', async ({
  page,
}) => {
  await page.goto(`/verificar/1/${'A'.repeat(43)}`);

  await expect(page.getByRole('heading', { name: 'Verificar un recibo' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText(
    'No encontramos un recibo emitido con este código',
  );
  await expect(page).toHaveURL(/\/verificar\//);
  await expectAccessible(page, 'Verificar un recibo');
});
