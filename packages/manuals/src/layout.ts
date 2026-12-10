// Lays a Book out as one HTML document for Chromium to print (press.ts): the cover, the
// contents, the parts and the back matter, each on its own named page so the running head
// says where the reader is. The look lives in manual.css.
import type { Block, Book, Chapter, Figure, PageMap, Part, Step, Table } from './book.ts';
import { escape, inline } from './html.ts';

/**
 * Every screenshot at one scale: a phone 412 CSS pixels wide prints 6 cm wide, so a card
 * cut from a screen prints exactly as big as it is on the full screen.
 */
export const CM_PER_PIXEL = 6 / 412;

/**
 * One weight and style of a font, as a file URL. Static fonts, not variable ones: Chromium
 * embeds a variable font as Type 3, which some PDF readers draw blurred.
 */
export interface FontFace {
  readonly family: 'Atkinson Hyperlegible Next' | 'JetBrains Mono';
  readonly weight: number;
  readonly style: 'normal' | 'italic';
  readonly url: string;
}

export interface LayoutOptions {
  /** manual.css. */
  readonly css: string;
  readonly fonts: readonly FontFace[];
  /** Where each heading fell in the previous printing; null the first time. */
  readonly pages: PageMap | null;
}

/** A line of the contents, and of the PDF's bookmarks: a part has its chapters below. */
export interface Entry {
  /** The anchor it links to, and the key of its page. */
  readonly id: string;
  readonly number?: string;
  readonly title: string;
  readonly children: readonly Entry[];
}

const GLOSSARY_ID = 'glossary';

const entryOf = (chapter: Chapter): Entry => ({
  id: chapter.id,
  title: chapter.title,
  children: [],
  ...(chapter.number && { number: chapter.number }),
});

/** The contents, in order: the opening, the parts with their chapters, the back matter. */
export function contentsOf(book: Book): Entry[] {
  const entries: Entry[] = [
    ...book.opening.map(entryOf),
    ...book.parts.map((part) => ({
      id: part.id,
      number: String(part.number),
      title: part.title,
      children: part.chapters.map(entryOf),
    })),
    ...(book.glossary.length > 0 ? [{ id: GLOSSARY_ID, title: 'Glosario', children: [] }] : []),
    entryOf(book.closing),
  ];
  const ids = anchorsIn(entries);
  const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (repeated.length > 0) throw new Error(`Anchors must be unique: ${repeated.join(', ')}`);
  return entries;
}

const anchorsIn = (entries: readonly Entry[]): string[] =>
  entries.flatMap((entry) => [entry.id, ...anchorsIn(entry.children)]);

/** The anchors whose pages the contents need. */
export const anchorsOf = (book: Book) => anchorsIn(contentsOf(book));

/** A CSS string literal, for the running heads. */
function cssString(text: string): string {
  return `"${text.replace(/[\\"]/g, (character) => `\\${character}`)}"`;
}

/** The app's icon: the building's windows, as favicon.svg draws them. */
export function icon(size: string, square: string, windows: string): string {
  const panes = [5, 10, 15, 20, 25]
    .flatMap((y) => [9, 17].map((x) => `<rect x="${x}" y="${y}" width="6" height="3"/>`))
    .join('');
  return (
    `<svg class="icon" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">` +
    `<rect width="32" height="32" rx="4" fill="${square}"/><g fill="${windows}">${panes}</g></svg>`
  );
}

/** One named page per part, and the pages around them, each with its running head. */
function pageRules(book: Book): string {
  const head = (name: string, text: string) =>
    `@page ${name} { @top-left { content: ${cssString(text)}; } }`;
  return [
    `@page { @top-right { content: ${cssString(book.runningTitle)}; } ` +
      `@bottom-left { content: ${cssString(`Versión ${book.edition.version} · ${book.edition.date}`)}; } }`,
    head('contents', 'Contenido'),
    head('opening', book.opening[0]?.title ?? ''),
    ...book.parts.map((part) => head(`part-${part.number}`, `${part.number} · ${part.title}`)),
    head('back', 'Glosario y notas'),
    ...book.parts.map((part) => `.part-${part.number} { page: part-${part.number}; }`),
  ].join('\n');
}

function fontFaces(fonts: readonly FontFace[]): string {
  return fonts
    .map(
      (face) =>
        `@font-face { font-family: ${cssString(face.family)}; font-style: ${face.style}; ` +
        `font-weight: ${face.weight}; src: url(${cssString(face.url)}) format('woff2'); }`,
    )
    .join('\n');
}

function cover(book: Book): string {
  return `<section class="cover" aria-label="Portada">
  <div class="cover-band">
    <p class="cover-building">Edificio Correspondencia 63</p>
    ${icon('4.2cm', '#ffffff', '#1f3355')}
  </div>
  <div class="cover-body">
    <p class="cover-brand">DepAdmin</p>
    <h1 class="cover-title">${escape(book.title)}</h1>
    <p class="cover-subtitle">${escape(book.subtitle)}</p>
  </div>
  <dl class="cover-meta">
    <div><dt>Versión de la app</dt><dd>${escape(book.edition.version)}</dd></div>
    <div><dt>Fecha</dt><dd>${escape(book.edition.date)}</dd></div>
    <div><dt>Dirección</dt><dd>depadmin.osspro.site</dd></div>
  </dl>
</section>`;
}

function contents(book: Book, pages: PageMap | null): string {
  const page = (id: string) => (pages ? String(pages.get(id) ?? '?') : '00');
  const line = (entry: Entry, kind: 'single' | 'part' | 'chapter') =>
    `<li class="toc-${kind}"><a href="#${entry.id}">` +
    (entry.number ? `<span class="toc-number">${escape(entry.number)}</span> ` : '') +
    `<span class="toc-title">${escape(entry.title)}</span></a>` +
    `<span class="toc-leader" aria-hidden="true"></span><span class="toc-page">${page(entry.id)}</span></li>`;
  const lines = contentsOf(book)
    .map((entry) =>
      entry.children.length === 0
        ? line(entry, 'single')
        : `<li class="toc-group"><ol>${line(entry, 'part')}${entry.children.map((child) => line(child, 'chapter')).join('')}</ol></li>`,
    )
    .join('\n');
  return `<nav class="contents" aria-labelledby="contents-title">
  <h1 id="contents-title">Contenido</h1>
  <ol class="toc">${lines}</ol>
</nav>`;
}

function figure(item: Figure): string {
  const width = (item.width * CM_PER_PIXEL).toFixed(2);
  const height = (item.height * CM_PER_PIXEL).toFixed(2);
  return `<figure><img src="${escape(new URL(`file://${item.path}`).href)}" alt="${escape(item.caption)}" style="width: ${width}cm; height: ${height}cm"><figcaption aria-hidden="true">${escape(item.caption)}</figcaption></figure>`;
}

function step(item: Step, number: number): string {
  return `<li class="step${item.figure ? ' has-figure' : ''}"><span class="badge" aria-hidden="true">${number}</span><div class="step-text"><p>${item.html}</p></div>${item.figure ? figure(item.figure) : ''}</li>`;
}

function table(item: Table): string {
  const [first, ...rest] = item.head;
  return `<table><caption>${escape(item.caption)}</caption><thead><tr><th scope="col">${escape(first ?? '')}</th>${rest.map((cell) => `<th scope="col">${escape(cell)}</th>`).join('')}</tr></thead><tbody>${item.rows
    .map(
      ([name, ...cells]) =>
        `<tr><th scope="row">${escape(name ?? '')}</th>${cells.map((cell) => `<td${cell === '—' ? ' class="no"' : ''}>${inline(cell)}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}

function block(item: Block): string {
  switch (item.kind) {
    case 'paragraph':
      return `<p class="lead">${item.html}</p>`;
    case 'steps':
      return `<section class="steps">${item.heading ? `<h3>${escape(item.heading)}</h3>` : ''}<ol>${item.steps.map((entry, index) => step(entry, index + 1)).join('')}</ol></section>`;
    case 'tips':
      return `<aside class="tips" aria-label="Consejos"><p class="tips-title">Consejos</p><ul>${item.items.map((tip) => `<li>${tip}</li>`).join('')}</ul></aside>`;
    case 'table':
      return table(item.table);
    case 'html':
      return item.html;
  }
}

function chapter(item: Chapter, level: 'h1' | 'h2'): string {
  const number = item.number ? `<span class="chapter-number">${escape(item.number)}</span> ` : '';
  return `<article class="chapter" id="${item.id}">
  <header class="chapter-head"><${level}>${number}<span>${escape(item.title)}</span></${level}>${item.summary ? `<p class="summary">${escape(item.summary)}</p>` : ''}</header>
  ${item.blocks.map(block).join('\n')}
</article>`;
}

function part(item: Part): string {
  return `<section class="part part-${item.number}" id="${item.id}">
  <header class="opener">
    <p class="opener-number" aria-hidden="true">${item.number}</p>
    <h1><span class="eyebrow">Parte ${item.number}</span> <span class="opener-title">${escape(item.title)}</span></h1>
    ${item.audience ? `<p class="audience">${escape(item.audience)}</p>` : ''}
    <p class="opener-intro">${item.intro}</p>
    <ol class="opener-list">${item.chapters.map((entry) => `<li><span class="toc-number">${escape(entry.number ?? '')}</span> ${escape(entry.title)}</li>`).join('')}</ol>
  </header>
  ${item.chapters.map((entry) => chapter(entry, 'h2')).join('\n')}
</section>`;
}

function glossary(book: Book): string {
  if (book.glossary.length === 0) return '';
  return `<section class="glossary" id="${GLOSSARY_ID}">
  <h1>Glosario</h1>
  <dl>${book.glossary.map((entry) => `<div><dt>${escape(entry.term)}</dt><dd>${escape(entry.meaning)}</dd></div>`).join('')}</dl>
</section>`;
}

/** The whole manual as one HTML document. */
export function renderBook(book: Book, options: LayoutOptions): string {
  contentsOf(book);
  return `<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<title>${escape(`${book.title} de DepAdmin`)}</title>
<style>
${fontFaces(options.fonts)}
${options.css}
${pageRules(book)}
</style>
</head>
<body>
<div class="watermark" aria-hidden="true">${icon('5cm', '#1f3355', '#ffffff')}<span>DepAdmin</span></div>
${cover(book)}
${contents(book, options.pages)}
<div class="opening">${book.opening.map((entry) => chapter(entry, 'h1')).join('\n')}</div>
${book.parts.map(part).join('\n')}
<div class="back">${glossary(book)}${chapter(book.closing, 'h1')}</div>
</body>
</html>
`;
}
