// Prints the manuals (phase 44, ADR-0050):
//   pnpm manuals                 both: the user manual into frontend/public/ (the app offers
//                                it) and the technical one into docs/, beside its source
//   pnpm manuals user|technical  only one of them
//   pnpm manuals --check         prints into a temporary folder and checks them, for CI
// After pnpm guide retakes the screenshots, or whenever a manual's text or the code changes.
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import type { Book } from './book.ts';
import { editionOf } from './edition.ts';
import { press } from './press.ts';
import { TECHNICAL_MANUAL_PDF, technicalManual } from './technical/technical-manual.ts';
import { USER_MANUAL_PDF, userManual } from './user-manual.ts';

const args = process.argv.slice(2);
const check = args.includes('--check');
const wanted = args.filter((arg) => !arg.startsWith('--'));
const edition = editionOf(new Date());

const manuals: Record<string, () => { book: Book; target: string }> = {
  user: () => ({ book: userManual(edition), target: USER_MANUAL_PDF }),
  technical: () => ({ book: technicalManual(edition), target: TECHNICAL_MANUAL_PDF }),
};
const unknown = wanted.filter((name) => !manuals[name]);
if (unknown.length > 0) throw new Error(`Unknown manual: ${unknown.join(', ')} (user, technical)`);

for (const name of wanted.length > 0 ? wanted : Object.keys(manuals)) {
  const { book, target } = manuals[name]!();
  const pressed = await press(book);
  const path = check ? join(tmpdir(), basename(target)) : target;
  await writeFile(path, pressed.pdf);
  const chapters = book.parts.reduce((sum, part) => sum + part.chapters.length, 0);
  console.log(
    `${book.title}: ${pressed.pages} páginas, ${book.parts.length} partes, ${chapters} capítulos, ` +
      `versión ${book.edition.version} → ${path}`,
  );
}
