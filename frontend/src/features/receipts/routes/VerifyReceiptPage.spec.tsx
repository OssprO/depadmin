import type { ReceiptVerification } from '@depadmin/shared';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, problem } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const CODE = 'Q2hlY2sgdGhlIHJlY2VpcHQgZmluZ2VycHJpbnQgb2s';
const anonymous = { 'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID') };
const answering = (result: ReceiptVerification) => {
  const api = fakeApi({ ...anonymous, 'GET /api/receipts/verify': () => Response.json(result) });
  renderApp(`/verificar/12/${CODE}`);
  return api;
};

describe('verifying a receipt by its QR code, without a session', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('shows an authentic receipt’s folio, date and amount', async () => {
    const api = answering({
      status: 'VALID',
      folio: 12,
      date: '2026-10-03',
      amount: 70000,
      issuedAt: '2026-10-04T16:30:00.000Z',
    });

    const verdict = await screen.findByRole('status');

    expect(verdict).toHaveTextContent('Recibo auténtico');
    expect(verdict).toHaveTextContent('Folio0012');
    expect(verdict).toHaveTextContent('3 de octubre de 2026');
    expect(verdict).toHaveTextContent('$700.00');
    expect(verdict).toHaveTextContent('Emitidodomingo, 4 de octubre de 2026, 10:30');
    const [call] = api.callsTo('GET /api/receipts/verify');
    expect(Object.fromEntries(call!.search)).toEqual({ folio: '12', code: CODE });
  });

  it.each([
    [{ status: 'NOT_VALID' } as const, 'No encontramos un recibo emitido con este código'],
    [{ status: 'CHANGED', folio: 12 } as const, 'el pago se corrigió después'],
    [{ status: 'CANCELLED', folio: 12 } as const, 'su pago se quitó del libro'],
  ])('says when it does not hold (%o)', async (result, text) => {
    answering(result);

    expect(await screen.findByRole('status')).toHaveTextContent(text);
    expect(screen.queryByText('Recibo auténtico')).not.toBeInTheDocument();
  });

  it('says when it was asked too often', async () => {
    fakeApi({
      ...anonymous,
      'GET /api/receipts/verify': () => problem(429, 'TOO_MANY_REQUESTS'),
    });
    renderApp(`/verificar/12/${CODE}`);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('is not a page for a malformed code', async () => {
    const api = fakeApi(anonymous);
    renderApp('/verificar/12/no-es-una-huella');

    expect(await screen.findByText(/no existe|No encontramos esta página/i)).toBeInTheDocument();
    expect(api.callsTo('GET /api/receipts/verify')).toHaveLength(0);
  });
});
