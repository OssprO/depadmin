// Prints the manuals (phase 44, ADR-0050):
//   pnpm manuals            the user manual, into frontend/public/ (the app offers it)
//   pnpm manuals --check    prints it into a temporary folder and checks it, for CI
// After pnpm guide retakes the screenshots, or whenever the guide's text changes.
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { editionOf } from './edition.ts';
import { press } from './press.ts';
import { USER_MANUAL_PDF, userManual } from './user-manual.ts';

const check = process.argv.includes('--check');

const book = userManual(editionOf(new Date()));
const pressed = await press(book);
const target = check ? join(tmpdir(), 'manual-de-usuario-depadmin.pdf') : USER_MANUAL_PDF;
await writeFile(target, pressed.pdf);

const chapters = book.parts.reduce((sum, part) => sum + part.chapters.length, 0);
console.log(
  `${book.title}: ${pressed.pages} páginas, ${book.parts.length} partes, ${chapters} temas, ` +
    `versión ${book.edition.version} → ${target}`,
);
