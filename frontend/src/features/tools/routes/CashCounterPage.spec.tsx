import type { SavedCashCount } from '@depadmin/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { historyOf } from '@/test/books';
import { fakeApi, owner501, problem, sessionFor, superadmin, tenant302 } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const totalRow = () => screen.getByText('Total').parentElement!;
const difference = () => screen.getByText('Diferencia').parentElement!;

/** The book's cash, as the home shows it: $6,130.00. */
const months = () => Response.json(historyOf());

const SAVED: SavedCashCount = {
  pieces: { 'bill-1000': 4, 'coin-50': 2 },
  account: 123456,
  cashAtSave: 425000,
  savedAt: '2027-01-13T00:40:00.000Z',
};

describe('tools', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('reaches the cash counter from «Más», for anyone signed in', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(tenant302), 'GET /api/months': months });
    const { router } = renderApp('/more');

    await userEvent.click(await screen.findByRole('link', { name: /Herramientas/ }));
    // The screen's own title: «Más» also has a group called «Herramientas» (phase 40), which
    // findBy may catch just before the navigation takes it away.
    expect(await screen.findByRole('heading', { name: 'Herramientas', level: 1 })).toBeVisible();
    await userEvent.click(await screen.findByRole('link', { name: /Contador de efectivo/ }));

    expect(
      await screen.findByRole('heading', { name: 'Contador de efectivo', level: 1 }),
    ).toBeVisible();
    expect(router.state.location.pathname).toBe('/tools/cash');
  });

  it('adds up the pieces as they are typed, and «Limpiar» starts over', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/months': months,
    });
    renderApp('/tools/cash');

    const fivehundreds = await screen.findByLabelText('Billetes de $500');
    expect(screen.getByRole('button', { name: 'Limpiar' })).toBeDisabled();
    await userEvent.type(fivehundreds, '3');
    await userEvent.type(screen.getByLabelText('Monedas de $20'), '2');
    // Only whole pieces: the point is dropped.
    await userEvent.type(screen.getByLabelText('Monedas de 50¢'), '7.');

    expect(screen.getByLabelText('Monedas de 50¢')).toHaveValue('7');
    expect(within(fivehundreds.closest('li')!).getByText('$1,500.00')).toBeVisible();
    expect(within(totalRow()).getByText('$1,543.50')).toBeVisible();
    const totals = within(totalRow().closest('dl')!);
    expect(totals.getByText('Billetes').parentElement).toHaveTextContent('Billetes$1,500.00');
    expect(totals.getByText('Monedas').parentElement).toHaveTextContent('Monedas$43.50');

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(within(totalRow()).getByText('$0.00')).toBeVisible();
    expect(fivehundreds).toHaveValue('');
    expect(screen.getByLabelText('Billetes de $1,000')).toHaveFocus();
    // A reader keeps nothing: besides what every screen asks (the session, the day's palette
    // and the notices to read), the counter only reads the book's cash.
    const everyScreen = ['GET /api/appearance/palette', 'GET /api/notices'];
    expect(
      api.calls.map((call) => call.route).filter((route) => !everyScreen.includes(route)),
    ).toEqual(['POST /api/auth/refresh', 'GET /api/months']);
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });

  it('moves to the next field on Enter, across bills, coins and the account', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(tenant302), 'GET /api/months': months });
    renderApp('/tools/cash');

    await userEvent.type(await screen.findByLabelText('Billetes de $20'), '4{Enter}');
    expect(screen.getByLabelText('Monedas de $20')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Monedas de 50¢'), '1{Enter}');
    expect(screen.getByLabelText('Importe en tu cuenta ($)')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Importe en tu cuenta ($)'), '{Enter}');
    expect(document.body).toHaveFocus();
    expect(within(totalRow()).getByText('$80.50')).toBeVisible();
  });

  it('adds the administrator’s account and compares the total with the book’s cash', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(tenant302), 'GET /api/months': months });
    renderApp('/tools/cash');

    await userEvent.type(await screen.findByLabelText('Billetes de $1,000'), '4');
    const account = screen.getByLabelText('Importe en tu cuenta ($)');
    await userEvent.type(account, '1234.56');
    expect(within(totalRow()).getByText('$5,234.56')).toBeVisible();
    expect(screen.getByText('Caja según el libro').parentElement).toHaveTextContent('$6,130.00');
    expect(difference()).toHaveTextContent('Faltan $895.44');

    await userEvent.clear(account);
    await userEvent.type(account, '2130');
    expect(difference()).toHaveTextContent('Cuadra');
    await userEvent.type(account, '.5');
    expect(difference()).toHaveTextContent('Sobran $0.50');

    await userEvent.type(account, 'x');
    expect(screen.getByText('Escribe un importe, como 1234.56')).toBeVisible();
    expect(within(totalRow()).getByText('$4,000.00')).toBeVisible();
  });

  it('keeps counting when the book’s cash cannot be loaded', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(tenant302),
      'GET /api/months': () => problem(503, 'SERVICE_UNAVAILABLE'),
    });
    renderApp('/tools/cash');

    await userEvent.type(await screen.findByLabelText('Billetes de $500'), '2');
    expect(within(totalRow()).getByText('$1,000.00')).toBeVisible();
    // A 503 is retried twice, after 1 and 2 seconds (query-client.ts): the error shows after
    // about 3, as long as findBy waits by default, so it gets room of its own.
    expect(
      await screen.findByText(
        /No se pudo cargar la caja del libro para compararla/,
        {},
        { timeout: 8000 },
      ),
    ).toBeVisible();
  });

  it('opens an owner’s saved count, saves it again and forgets it', async () => {
    let saved: SavedCashCount | null = SAVED;
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/months': months,
      'GET /api/tools/cash-count': () => Response.json({ saved }),
      'PUT /api/tools/cash-count': ({ body }) => {
        saved = {
          ...(body as Pick<SavedCashCount, 'pieces' | 'account'>),
          cashAtSave: 613000,
          savedAt: '2027-01-14T01:05:00.000Z',
        };
        return Response.json(saved);
      },
      'DELETE /api/tools/cash-count': () => {
        saved = null;
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/tools/cash');

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Guardado el 12 de enero de 2027 a las 18:40. La caja era $4,250.00; hoy es $6,130.00.',
    );
    expect(screen.getByLabelText('Billetes de $1,000')).toHaveValue('4');
    expect(screen.getByLabelText('Monedas de 50¢')).toHaveValue('2');
    expect(screen.getByLabelText('Importe en tu cuenta ($)')).toHaveValue('1234.56');
    expect(within(totalRow()).getByText('$5,235.56')).toBeVisible();

    await userEvent.type(screen.getByLabelText('Billetes de $500'), '1');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Guardado el 13 de enero de 2027'),
    );
    expect(api.callsTo('PUT /api/tools/cash-count')[0]?.body).toEqual({
      pieces: { 'bill-1000': 4, 'bill-500': 1, 'coin-50': 2 },
      account: 123456,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Borrar lo guardado' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(api.callsTo('DELETE /api/tools/cash-count')).toHaveLength(1);
    // Only what was kept goes: the screen keeps its count until «Limpiar».
    expect(screen.getByLabelText('Billetes de $500')).toHaveValue('1');
  });

  it('lets the superadmin count and compare without keeping anything', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/months': months,
    });
    renderApp('/tools/cash');

    expect(await screen.findByText('Caja según el libro')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    expect(api.callsTo('GET /api/tools/cash-count')).toHaveLength(0);
  });
});
