import { Injectable } from '@nestjs/common';
import { renderToBuffer } from '@react-pdf/renderer';
import type { DocumentRenderer, PrintedDocument } from '../../application/index.js';
import { GoverningDocumentPdf } from './governing-document-pdf.js';

/** The version in force as a PDF, with @react-pdf/renderer like the monthly report. */
@Injectable()
export class ReactPdfDocumentRenderer implements DocumentRenderer {
  async render(document: PrintedDocument): Promise<Uint8Array> {
    return new Uint8Array(await renderToBuffer(<GoverningDocumentPdf document={document} />));
  }
}
