// Builders shared by the specs.
import type { Book, Chapter } from './book.ts';

/** The first bytes of a PNG: its signature and its IHDR chunk's size fields. */
export function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  bytes.set(new TextEncoder().encode('IHDR'), 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

const chapter = (id: string, number: string, title: string): Chapter => ({
  id,
  number,
  title,
  summary: `Resumen de ${title}`,
  blocks: [
    {
      kind: 'steps',
      steps: [
        {
          html: 'Toca <strong>«Agregar»</strong>.',
          figure: { path: '/tmp/a b.png', width: 412, height: 206, caption: 'Un "formulario"' },
        },
        { html: 'Listo.' },
      ],
    },
    { kind: 'tips', items: ['Un consejo.'] },
  ],
});

/** A small book: an opening, two parts of two chapters, a glossary and a closing. */
export function sampleBook(): Book {
  return {
    title: 'Manual de usuario',
    subtitle: 'Para probar',
    runningTitle: 'Manual · "DepAdmin"',
    edition: { version: '1.13.0', date: '9 de diciembre de 2026' },
    opening: [{ id: 'opening', title: 'Antes de empezar', blocks: [] }],
    parts: [
      {
        id: 'part-a',
        number: 1,
        title: 'Primeros pasos',
        audience: 'Para todos',
        intro: 'Lo primero.',
        chapters: [chapter('a1', '1.1', 'Entrar'), chapter('a2', '1.2', 'Salir')],
      },
      {
        id: 'part-b',
        number: 2,
        title: 'Tu depto',
        intro: 'Lo tuyo.',
        chapters: [chapter('b1', '2.1', 'Pagar'), chapter('b2', '2.2', 'Votar')],
      },
    ],
    glossary: [{ term: 'Depto', meaning: 'Un departamento.' }],
    closing: { id: 'closing', title: 'Sobre este manual', blocks: [] },
  };
}
