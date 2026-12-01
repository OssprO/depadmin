import type { Attachment, Movement } from '@depadmin/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectSession } from '@/lib/http';
import { cleaningRow, octoberReport, paymentRow } from '@/test/books';
import { fakeApi, owner501, problem, sessionFor, superadmin } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

// The files of a row (ADR-0036): a ticket, an invoice.

const ticket: Attachment = {
  id: '1f2e3d4c-5b6a-4978-8a9b-0c1d2e3f4a5b',
  name: 'ticket.jpg',
  mediaType: 'image/jpeg',
  size: 120_000,
};
const invoice: Attachment = {
  id: '2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d',
  name: 'factura.pdf',
  mediaType: 'application/pdf',
  size: 80_000,
};

const withFiles = (movement: Movement, attachments: Attachment[]): Movement => ({
  ...movement,
  attachments,
});

const filesOf = (movement: Movement) => `/api/movements/${movement.id}/attachments`;
const photoBytes = () => new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));

describe('the files of a row', () => {
  beforeEach(() => {
    // jsdom cannot make object URLs; the app only hands them to an <img>.
    URL.createObjectURL = vi.fn(() => 'blob:attachment');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    connectSession(null);
    vi.unstubAllGlobals();
  });

  it('are shown in the row, added from a file and taken off, by whoever writes the month', async () => {
    let attachments = [ticket];
    const report = () =>
      octoberReport({ movements: [withFiles(paymentRow, attachments), cleaningRow] });
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/months/2026-10': () => Response.json(report()),
      [`GET ${filesOf(paymentRow)}/${ticket.id}`]: photoBytes,
      [`POST ${filesOf(paymentRow)}`]: () => {
        attachments = [ticket, invoice];
        return Response.json(invoice, { status: 201 });
      },
      [`DELETE ${filesOf(paymentRow)}/${ticket.id}`]: () => {
        attachments = [invoice];
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/book/2026-10');

    const row = await screen.findByRole('button', { name: /Pago Depto 401.*con 1 comprobante/ });
    await userEvent.click(row);
    const files = await screen.findByRole('region', { name: 'Comprobantes' });
    await userEvent.click(within(files).getByRole('button', { name: 'Ver «ticket.jpg»' }));
    expect(await within(files).findByRole('img', { name: 'ticket.jpg' })).toBeInTheDocument();
    expect(api.callsTo(`GET ${filesOf(paymentRow)}/${ticket.id}`)).toHaveLength(1);

    const pdf = new File(['%PDF-1.7'], 'factura.pdf', { type: 'application/pdf' });
    await userEvent.upload(screen.getByTestId('attachment-file'), pdf);
    await vi.waitFor(() => expect(api.callsTo(`POST ${filesOf(paymentRow)}`)).toHaveLength(1));
    const sent = api.callsTo(`POST ${filesOf(paymentRow)}`)[0]?.body as FormData;
    expect((sent.get('file') as File).name).toBe('factura.pdf');
    expect(
      await within(files).findByRole('button', { name: 'Ver «factura.pdf»' }),
    ).toBeInTheDocument();

    await userEvent.click(within(files).getByRole('button', { name: 'Quitar «ticket.jpg»' }));
    await userEvent.click(within(files).getByRole('button', { name: 'Sí, quitar' }));
    await vi.waitFor(() =>
      expect(within(files).queryByRole('button', { name: 'Ver «ticket.jpg»' })).toBeNull(),
    );
    expect(api.callsTo(`DELETE ${filesOf(paymentRow)}/${ticket.id}`)).toHaveLength(1);
  });

  it('refuses a file that is neither a photo nor a PDF before sending it', async () => {
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/months/2026-10': () => Response.json(octoberReport()),
    });
    renderApp('/book/2026-10');

    await userEvent.click(await screen.findByRole('button', { name: /Pago Depto 401/ }));
    await screen.findByRole('region', { name: 'Comprobantes' });
    const notes = new File(['hola'], 'notas.txt', { type: 'text/plain' });
    await userEvent.upload(screen.getByTestId('attachment-file'), notes, { applyAccept: false });

    expect(
      await screen.findByText(
        '«notas.txt»: Solo se aceptan fotos (JPG, PNG o WebP) y archivos PDF.',
      ),
    ).toBeInTheDocument();
    expect(api.callsTo(`POST ${filesOf(paymentRow)}`)).toEqual([]);
  });

  it('are shown to whoever only reads, from a row that has them', async () => {
    fakeApi({
      'POST /api/auth/refresh': sessionFor(owner501),
      'GET /api/months/2026-10': () =>
        Response.json(
          octoberReport({
            canWrite: false,
            movements: [withFiles(paymentRow, [invoice]), cleaningRow],
          }),
        ),
    });
    renderApp('/book/2026-10');

    await userEvent.click(
      await screen.findByRole('button', { name: /Pago Depto 401.*con 1 comprobante/ }),
    );
    const files = await screen.findByRole('region', { name: 'Comprobantes' });
    expect(within(files).getByRole('button', { name: 'Ver «factura.pdf»' })).toBeInTheDocument();
    expect(within(files).queryByRole('button', { name: /Quitar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Agregar archivo/ })).toBeNull();
    // A row without files is not something to open.
    expect(screen.queryByRole('button', { name: /Limpieza/ })).toBeNull();
  });

  it('go with a new row once it is saved, and can be retried if one fails', async () => {
    let uploads = 0;
    const api = fakeApi({
      'POST /api/auth/refresh': sessionFor(superadmin),
      'GET /api/months/2026-10': () => Response.json(octoberReport()),
      'POST /api/movements': () => Response.json({ id: paymentRow.id }, { status: 201 }),
      [`POST ${filesOf(paymentRow)}`]: () =>
        ++uploads === 1
          ? problem(503, 'SERVICE_UNAVAILABLE')
          : Response.json(invoice, { status: 201 }),
    });
    renderApp('/book/2026-10');

    await userEvent.click(await screen.findByRole('button', { name: /Agregar/ }));
    await userEvent.selectOptions(
      await screen.findByLabelText('Depto'),
      'Depto 302 · debe $700.00',
    );
    const pdf = new File(['%PDF-1.7'], 'factura.pdf', { type: 'application/pdf' });
    await userEvent.upload(screen.getByTestId('attachment-file'), pdf);
    expect(await screen.findByText('factura.pdf')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(
      await screen.findByText(/El movimiento se guardó, pero «factura.pdf» no se subió/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await vi.waitFor(() => expect(screen.queryByLabelText('Depto')).not.toBeInTheDocument());
    expect(api.callsTo('POST /api/movements')).toHaveLength(1);
    expect(api.callsTo(`POST ${filesOf(paymentRow)}`)).toHaveLength(2);
  });
});
