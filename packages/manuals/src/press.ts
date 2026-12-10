// Prints a Book to PDF with Chromium (Playwright's, the one the browser tests use). Twice at
// least: the first printing says where each chapter fell, the second writes those pages in
// the contents, and it stops once a printing agrees with the one before. pdf.ts adds the
// bookmarks and the properties.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright-core';
import type { Book, PageMap } from './book.ts';
import { anchorsOf, contentsOf, type FontFace, renderBook } from './layout.ts';
import { addBookmarks, describe, pagesOf, samePages } from './pdf.ts';

/** A font file of a Fontsource package, as a file URL. */
function face(family: FontFace['family'], weight: number, style: FontFace['style']): FontFace {
  const name = family.toLowerCase().replaceAll(' ', '-');
  const file = `@fontsource/${name}/files/${name}-latin-${weight}-${style}.woff2`;
  return {
    family,
    weight,
    style,
    url: pathToFileURL(fileURLToPath(import.meta.resolve(file))).href,
  };
}

/** The weights manual.css uses. */
const FONTS: readonly FontFace[] = [
  face('Atkinson Hyperlegible Next', 400, 'normal'),
  face('Atkinson Hyperlegible Next', 400, 'italic'),
  face('Atkinson Hyperlegible Next', 600, 'normal'),
  face('Atkinson Hyperlegible Next', 700, 'normal'),
  ...[200, 400, 600, 700, 800].map((weight) => face('JetBrains Mono', weight, 'normal')),
];

const CSS = new URL('./manual.css', import.meta.url);

/** More would mean the page numbers move the chapters, which they cannot. */
const MAX_PRINTINGS = 4;

export interface Pressed {
  readonly pdf: Uint8Array;
  readonly pages: number;
  /** The page of each part and chapter. */
  readonly anchors: PageMap;
}

/** The book as a PDF, its contents with the right pages, bookmarked and described. */
export async function press(book: Book, printedAt = new Date()): Promise<Pressed> {
  const css = await readFile(CSS, 'utf8');
  const anchors = anchorsOf(book);
  const folder = await mkdtemp(join(tmpdir(), 'depadmin-manual-'));
  const browser = await chromium.launch();
  try {
    let pages: PageMap | null = null;
    for (let printing = 1; printing <= MAX_PRINTINGS; printing++) {
      const file = join(folder, 'manual.html');
      await writeFile(file, renderBook(book, { css, fonts: FONTS, pages }));
      const page = await browser.newPage();
      await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const broken = await page.evaluate(() =>
        [...document.images]
          .filter((image) => !image.complete || image.naturalWidth === 0)
          .map((image) => image.src),
      );
      if (broken.length > 0) throw new Error(`Images that did not load: ${broken.join(', ')}`);
      const printed = await page.pdf({
        preferCSSPageSize: true,
        printBackground: true,
        tagged: true,
      });
      await page.close();
      const pdf = await PDFDocument.load(printed);
      const found = pagesOf(pdf, anchors);
      if (pages && samePages(pages, found)) {
        addBookmarks(pdf, contentsOf(book));
        describe(pdf, book, printedAt);
        return { pdf: await pdf.save(), pages: pdf.getPageCount(), anchors: found };
      }
      pages = found;
    }
    throw new Error(`The page numbers did not settle after ${MAX_PRINTINGS} printings`);
  } finally {
    await browser.close();
    await rm(folder, { recursive: true, force: true });
  }
}
