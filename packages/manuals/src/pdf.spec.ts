import type { PDFRef } from 'pdf-lib';
import { PDFDict, PDFDocument, PDFHexString, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { contentsOf } from './layout.ts';
import { addBookmarks, bookmarkTitle, describe as describePdf, pagesOf, samePages } from './pdf.ts';
import { sampleBook } from './testing.ts';

/** A PDF of `count` pages whose named destinations point where Chromium would put them. */
async function printed(count: number, anchors: Record<string, number>) {
  const document = await PDFDocument.create();
  for (let page = 0; page < count; page++) document.addPage();
  const refs = document.getPages().map((page) => page.ref);
  const dests = document.context.obj(
    Object.fromEntries(
      Object.entries(anchors).map(([id, page]) => [
        id,
        document.context.obj([refs[page - 1]!, PDFName.of('XYZ'), null, null, null]),
      ]),
    ),
  );
  document.catalog.set(PDFName.of('Dests'), dests);
  return document;
}

describe('the finished PDF', () => {
  it('reads the page each anchor landed on', async () => {
    const document = await printed(5, { a1: 2, b1: 5 });
    expect([...pagesOf(document, ['a1', 'b1'])]).toEqual([
      ['a1', 2],
      ['b1', 5],
    ]);
  });

  it('fails naming the anchors the PDF lacks', async () => {
    const document = await printed(2, { a1: 1 });
    expect(() => pagesOf(document, ['a1', 'b1', 'b2'])).toThrow(
      'The PDF has no destination for: b1, b2',
    );
  });

  it('tells two printings apart by any anchor that moved', () => {
    const a = new Map([
      ['a1', 3],
      ['b1', 7],
    ]);
    expect(samePages(a, new Map(a))).toBe(true);
    expect(samePages(a, new Map([...a, ['b1', 8]]))).toBe(false);
    expect(samePages(a, new Map([['a1', 3]]))).toBe(false);
  });

  it('titles the bookmarks as the contents do', () => {
    const [opening, part] = contentsOf(sampleBook());
    expect(bookmarkTitle(opening!)).toBe('Antes de empezar');
    expect(bookmarkTitle(part!)).toBe('Parte 1 · Primeros pasos');
    expect(bookmarkTitle(part!.children[1]!)).toBe('1.2 Salir');
  });

  it('bookmarks every entry, the parts closed over their chapters', async () => {
    const document = await printed(3, {});
    addBookmarks(document, contentsOf(sampleBook()));

    const outlines = document.catalog.lookup(PDFName.of('Outlines'), PDFDict);
    const titles: string[] = [];
    const walk = (first: unknown, depth: number) => {
      let ref = first as PDFRef | undefined;
      while (ref) {
        const item = document.context.lookup(ref, PDFDict);
        const title = item.lookup(PDFName.of('Title'), PDFHexString).decodeText();
        titles.push(`${'  '.repeat(depth)}${title} → ${String(item.get(PDFName.of('Dest')))}`);
        walk(item.get(PDFName.of('First')), depth + 1);
        ref = item.get(PDFName.of('Next')) as PDFRef | undefined;
      }
    };
    walk(outlines.get(PDFName.of('First')), 0);

    expect(titles).toEqual([
      'Antes de empezar → /opening',
      'Parte 1 · Primeros pasos → /part-a',
      '  1.1 Entrar → /a1',
      '  1.2 Salir → /a2',
      'Parte 2 · Tu depto → /part-b',
      '  2.1 Pagar → /b1',
      '  2.2 Votar → /b2',
      'Glosario → /glossary',
      'Sobre este manual → /closing',
    ]);
    expect(String(document.catalog.get(PDFName.of('PageMode')))).toBe('/UseOutlines');
    const part = document.context.lookup(
      outlines.lookup(PDFName.of('First'), PDFDict).get(PDFName.of('Next')),
      PDFDict,
    );
    expect(String(part.get(PDFName.of('Count')))).toBe('-2');
  });

  it('describes the document for readers and searches', async () => {
    const document = await printed(1, {});
    describePdf(document, sampleBook(), new Date('2026-12-09T18:00:00Z'));
    const saved = await PDFDocument.load(await document.save(), { updateMetadata: false });
    expect(saved.getTitle()).toBe('Manual de usuario de DepAdmin');
    expect(saved.getAuthor()).toBe('DepAdmin');
    expect(saved.getSubject()).toBe('Para probar Versión 1.13.0.');
    expect(saved.getCreationDate()?.toISOString()).toBe('2026-12-09T18:00:00.000Z');
    expect(String(saved.catalog.get(PDFName.of('Lang')))).toContain('es-MX');
  });
});
