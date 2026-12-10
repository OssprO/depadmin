// What Chromium's PDF lacks, added with pdf-lib: the page of each chapter (read from the
// named destinations its contents link to), the bookmarks with their titles as written
// (Chromium's drop a space where a heading wraps), and the document's properties.
import {
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRef,
} from 'pdf-lib';
import type { Book, PageMap } from './book.ts';
import type { Entry } from './layout.ts';

/** Where a named destination points: an array, or a dictionary holding it under /D. */
function destinationOf(dests: PDFDict, id: string): PDFArray | undefined {
  const value = dests.lookup(PDFName.of(id));
  if (value instanceof PDFArray) return value;
  if (value instanceof PDFDict) return value.lookupMaybe(PDFName.of('D'), PDFArray);
  return undefined;
}

/** The page (from 1) each anchor is on; it fails naming the ones the PDF lacks. */
export function pagesOf(document: PDFDocument, ids: readonly string[]): PageMap {
  const dests = document.catalog.lookupMaybe(PDFName.of('Dests'), PDFDict);
  const pages = document.getPages().map((page) => page.ref);
  const found = new Map<string, number>();
  for (const id of ids) {
    const target = dests && destinationOf(dests, id)?.get(0);
    const index = target instanceof PDFRef ? pages.indexOf(target) : -1;
    if (index >= 0) found.set(id, index + 1);
  }
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length > 0) throw new Error(`The PDF has no destination for: ${missing.join(', ')}`);
  return found;
}

/** Whether two printings put every anchor on the same page. */
export function samePages(a: PageMap, b: PageMap): boolean {
  return a.size === b.size && [...a].every(([id, page]) => b.get(id) === page);
}

/** A bookmark's title: «Parte 1 · Primeros pasos», «1.1 Entrar por primera vez». */
export function bookmarkTitle(entry: Entry): string {
  if (!entry.number) return entry.title;
  return entry.children.length > 0
    ? `Parte ${entry.number} · ${entry.title}`
    : `${entry.number} ${entry.title}`;
}

/**
 * The bookmarks, as the contents: the parts closed, each with its chapters. Each one goes
 * to its heading's named destination, so it lands on the heading, not just its page.
 */
export function addBookmarks(document: PDFDocument, entries: readonly Entry[]): void {
  const { context } = document;
  const root = context.nextRef();

  /** Writes one level of bookmarks under `parent`; returns the first and last. */
  const level = (items: readonly Entry[], parent: PDFRef): [PDFRef, PDFRef] => {
    const refs = items.map(() => context.nextRef());
    items.forEach((item, index) => {
      const fields: Record<string, unknown> = {
        Title: PDFHexString.fromText(bookmarkTitle(item)),
        Parent: parent,
        Dest: PDFName.of(item.id),
      };
      if (index > 0) fields['Prev'] = refs[index - 1];
      if (index < refs.length - 1) fields['Next'] = refs[index + 1];
      if (item.children.length > 0) {
        const [first, last] = level(item.children, refs[index]!);
        // Negative: closed, with that many below.
        Object.assign(fields, { First: first, Last: last, Count: -item.children.length });
      }
      context.assign(refs[index]!, context.obj(fields as Parameters<typeof context.obj>[0]));
    });
    return [refs[0]!, refs.at(-1)!];
  };

  const [first, last] = level(entries, root);
  context.assign(
    root,
    context.obj({
      Type: 'Outlines',
      First: first,
      Last: last,
      Count: PDFNumber.of(entries.length),
    }),
  );
  document.catalog.set(PDFName.of('Outlines'), root);
  // Opens with the bookmarks beside the pages.
  document.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

/** The document's properties, which a PDF reader shows and a search indexes. */
export function describe(document: PDFDocument, book: Book, printedAt: Date): void {
  document.setTitle(`${book.title} de DepAdmin`, { showInWindowTitleBar: true });
  document.setAuthor('DepAdmin');
  document.setSubject(`${book.subtitle} Versión ${book.edition.version}.`);
  document.setKeywords(['DepAdmin', book.title, `versión ${book.edition.version}`]);
  document.setCreator('DepAdmin (packages/manuals)');
  document.setLanguage('es-MX');
  document.setCreationDate(printedAt);
  document.setModificationDate(printedAt);
}
