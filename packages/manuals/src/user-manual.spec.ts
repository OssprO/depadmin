import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { GUIDE, TOPICS } from '../../../frontend/src/features/help/guide.ts';
import { renderBook } from './layout.ts';
import { pngHeader } from './testing.ts';
import { ACCOUNTS_TABLE, userManual } from './user-manual.ts';

// The screenshots as e2e/guide/ saves them: a phone 412 pixels wide, at twice its pixels.
const folder = `${mkdtempSync(join(tmpdir(), 'manual-shots-'))}/`;
mkdirSync(folder, { recursive: true });
for (const topic of TOPICS)
  for (const section of topic.sections)
    for (const step of section.steps)
      if (step.shot) writeFileSync(`${folder}${step.shot}.png`, pngHeader(824, 1200));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const edition = { version: '1.13.0', date: '9 de diciembre de 2026' };
const book = userManual(edition, folder);

describe('the user manual', () => {
  it('has a part per part of the guide, numbered, each task a numbered chapter', () => {
    expect(book.parts.map((part) => `${part.number} ${part.title}`)).toEqual(
      GUIDE.map((part, index) => `${index + 1} ${part.title}`),
    );
    expect(book.parts.flatMap((part) => part.chapters.map((chapter) => chapter.title))).toEqual(
      TOPICS.map((topic) => topic.title),
    );
    expect(book.parts[3]!.chapters[2]!.number).toBe('4.3');
  });

  it('shows each screenshot at the phone’s size, captioned with what it shows', () => {
    const steps = book.parts[0]!.chapters[0]!.blocks.flatMap((block) =>
      block.kind === 'steps' ? block.steps : [],
    );
    expect(steps[0]!.figure).toEqual({
      path: `${folder}sign-in.png`,
      width: 412,
      height: 600,
      caption: 'La pantalla para iniciar sesión, con los campos Usuario y Contraseña.',
    });
  });

  it('opens with how to read it and what each account can do', () => {
    const [opening] = book.opening;
    expect(opening!.title).toBe('Antes de empezar');
    expect(opening!.blocks.some((block) => block.kind === 'table')).toBe(true);
    for (const row of ACCOUNTS_TABLE.rows) expect(row).toHaveLength(ACCOUNTS_TABLE.head.length);
  });

  it('says which version it describes and that its screenshots are examples', () => {
    const html = renderBook(book, { css: '', fonts: [], pages: null });
    expect(html).toContain('Este manual corresponde a la versión 1.13.0 de DepAdmin');
    expect(html).toContain('datos de ejemplo');
  });

  it('never says the app is made in Mexico, like the other documents', () => {
    const html = renderBook(book, { css: '', fonts: [], pages: null });
    expect(html).not.toMatch(/Hecho en México/i);
  });

  it('fails when a screenshot the guide shows was not taken', () => {
    rmSync(`${folder}sign-in.png`);
    expect(() => userManual(edition, folder)).toThrow(/sign-in\.png/);
  });
});
