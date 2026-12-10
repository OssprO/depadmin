import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { fakeApi, owner501, problem, sessionFor } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';
import { GLOSSARY, GUIDE, TOPICS } from '../guide';

describe('the user guide', () => {
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('is open to visitors, from the login screen, without asking the API', async () => {
    const api = fakeApi({ 'POST /api/auth/refresh': () => problem(401, 'SESSION_INVALID') });
    const { router } = renderApp('/login');

    await userEvent.click(await screen.findByRole('link', { name: 'Lee la guía paso a paso' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ayuda' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/help');
    // A section per part, by kind of account, with its tasks.
    const parts = screen.getAllByRole('region');
    expect(
      parts.map((part) => within(part).getByRole('heading', { level: 2 }).textContent),
    ).toEqual(GUIDE.map((part, index) => `${index + 1}. ${part.title}`));
    expect(within(parts[4]!).getByText('Para el superadmin')).toBeInTheDocument();
    const topics = parts.flatMap((part) => within(part).getAllByRole('link'));
    expect(topics).toHaveLength(TOPICS.length);
    expect(screen.getByRole('link', { name: 'Descargar el manual en PDF' })).toHaveAttribute(
      'href',
      '/manual-de-usuario-depadmin.pdf',
    );
    expect(api.callsTo('POST /api/auth/refresh')).toHaveLength(1);
  });

  it('walks a task step by step and leads to the next one', async () => {
    fakeApi({});
    const { router } = renderApp('/help/sign-in');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Entrar por primera vez' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Primeros pasos · Para todos')).toBeInTheDocument();
    const steps = within(screen.getAllByRole('list')[0]!).getAllByRole('listitem');
    expect(steps).toHaveLength(5);
    expect(within(steps[2]!).getByRole('img')).toHaveAttribute('src', '/help/choose-password.png');
    // The names to tap stand out.
    expect(within(steps[2]!).getByText('«Guardar contraseña»').tagName).toBe('STRONG');
    expect(screen.getByRole('complementary', { name: 'Consejos' })).toHaveTextContent(
      /recupérala tú: ve «Si olvidaste tu contraseña»\. Si no, pídele al administrador una temporal/,
    );

    await userEvent.click(screen.getByRole('link', { name: /Siguiente: Moverte por la app/ }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Moverte por la app' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/help/navigation');
  });

  it('goes on from the last task of a part to the first of the next', async () => {
    fakeApi({});
    renderApp('/help/terms');

    await userEvent.click(
      await screen.findByRole('link', { name: /Siguiente: Si tu cuenta es de solo lectura/ }),
    );

    expect(
      await screen.findByText(
        'Consultar las cuentas del edificio · Para todos, también las cuentas de solo lectura',
      ),
    ).toBeInTheDocument();
  });

  it('splits the install steps by phone, with no screenshots of the browser', async () => {
    fakeApi({});
    renderApp('/help/install');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'En Android (Chrome)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'En iPhone (Safari)' }),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('says so for a task that does not exist', async () => {
    fakeApi({});
    renderApp('/help/no-such-task');

    expect(await screen.findByText('Esta página no existe.')).toBeInTheDocument();
  });

  it('explains the words of the app in a glossary', async () => {
    fakeApi({});
    renderApp('/help');

    await userEvent.click(
      await screen.findByRole('link', { name: 'Glosario: las palabras de la app' }),
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Glosario' })).toBeInTheDocument();
    const terms = screen.getAllByRole('term');
    expect(terms).toHaveLength(GLOSSARY.length);
    expect(terms[0]).toHaveTextContent('Adelanto');
  });

  it('is in «Más» for whoever is signed in', async () => {
    fakeApi({ 'POST /api/auth/refresh': sessionFor(owner501) });
    renderApp('/more');

    await userEvent.click(await screen.findByRole('link', { name: /Ayuda/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Ayuda' })).toBeInTheDocument();
  });
});
