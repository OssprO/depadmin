import { describe, expect, it } from 'vitest';
import { anchorsOf, CM_PER_PIXEL, contentsOf, icon, renderBook } from './layout.ts';
import { sampleBook } from './testing.ts';

const options = { css: '/* css */', fonts: [], pages: null };

describe('the layout', () => {
  it('lists the contents as the book goes, the parts with their chapters', () => {
    const contents = contentsOf(sampleBook());
    expect(contents.map((entry) => entry.title)).toEqual([
      'Antes de empezar',
      'Primeros pasos',
      'Tu depto',
      'Glosario',
      'Sobre este manual',
    ]);
    expect(contents[1]!.children.map((entry) => `${entry.number} ${entry.title}`)).toEqual([
      '1.1 Entrar',
      '1.2 Salir',
    ]);
    expect(anchorsOf(sampleBook())).toEqual([
      'opening',
      'part-a',
      'a1',
      'a2',
      'part-b',
      'b1',
      'b2',
      'glossary',
      'closing',
    ]);
  });

  it('refuses two headings with one anchor, which a link could not tell apart', () => {
    const book = sampleBook();
    const twice = { ...book, closing: { ...book.closing, id: 'a1' } };
    expect(() => contentsOf(twice)).toThrow('Anchors must be unique: a1');
  });

  it('writes the page of each entry once it knows them, and a placeholder before', () => {
    const pages = new Map(anchorsOf(sampleBook()).map((id, index) => [id, index + 3]));
    const first = renderBook(sampleBook(), options);
    const second = renderBook(sampleBook(), { ...options, pages });
    expect(first).toContain('<a href="#a1"><span class="toc-number">1.1</span> ');
    expect(first.match(/class="toc-page">00</g)).toHaveLength(9);
    expect(second).toMatch(/href="#b2">.*?class="toc-page">9</);
    expect(second).toMatch(/href="#closing">.*?class="toc-page">11</);
  });

  it('gives each part its own named page, whose running head names it', () => {
    const html = renderBook(sampleBook(), options);
    expect(html).toContain('@page part-2 { @top-left { content: "2 · Tu depto"; } }');
    expect(html).toContain('.part-2 { page: part-2; }');
    // Quotes in a running head are escaped for CSS.
    expect(html).toContain('@top-right { content: "Manual · \\"DepAdmin\\""; }');
    expect(html).toContain('content: "Versión 1.13.0 · 9 de diciembre de 2026"');
  });

  it('prints every screenshot at one scale, with its caption', () => {
    const html = renderBook(sampleBook(), options);
    const width = (412 * CM_PER_PIXEL).toFixed(2);
    expect(width).toBe('6.00');
    expect(html).toContain(
      `<img src="file:///tmp/a%20b.png" alt="Un &quot;formulario&quot;" style="width: 6.00cm; height: 3.00cm">`,
    );
    expect(html).toContain('<figcaption aria-hidden="true">Un &quot;formulario&quot;</figcaption>');
  });

  it('puts the version and the date on the cover, and the mark on every page', () => {
    const html = renderBook(sampleBook(), options);
    expect(html).toContain('<dt>Versión de la app</dt><dd>1.13.0</dd>');
    expect(html).toContain('<dt>Fecha</dt><dd>9 de diciembre de 2026</dd>');
    expect(html).toContain(
      `<div class="watermark" aria-hidden="true">${icon('5cm', '#1f3355', '#ffffff')}`,
    );
  });

  it('lays out steps with their figures, tips and the glossary', () => {
    const html = renderBook(sampleBook(), options);
    expect(html).toContain(
      '<li class="step has-figure"><span class="badge" aria-hidden="true">1</span>',
    );
    expect(html).toContain('<li class="step"><span class="badge" aria-hidden="true">2</span>');
    expect(html).toContain('<aside class="tips" aria-label="Consejos">');
    expect(html).toContain('<dt>Depto</dt><dd>Un departamento.</dd>');
  });
});
