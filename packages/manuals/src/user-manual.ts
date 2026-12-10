// The user manual (phase 44): the guide of the help screens, part by part, with an opening
// that says how to read it and what each account can do, the glossary and where the manual
// comes from. Its content is frontend/src/features/help/guide.ts, the same as the app's.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  APP_ADDRESS,
  GLOSSARY,
  GUIDE,
  type GuidePart,
  type GuideTopic,
} from '../../../frontend/src/features/help/guide.ts';
import type { Block, Book, Chapter, Edition, Figure, Part } from './book.ts';
import { prose } from './html.ts';
import { pngSize } from './png.ts';

/** Where pnpm guide saves the screenshots. */
export const SHOTS = fileURLToPath(new URL('../../../frontend/public/help/', import.meta.url));

/** Where the app offers the manual, beside the help (MANUAL_PDF). */
export const USER_MANUAL_PDF = fileURLToPath(
  new URL('../../../frontend/public/manual-de-usuario-depadmin.pdf', import.meta.url),
);

/** Taken on a phone at twice its pixels (e2e/playwright.guide.config.ts). */
const SHOT_SCALE = 2;

/** A screenshot at the size of the phone's screen. */
export function shot(name: string, caption: string, folder = SHOTS): Figure {
  const path = `${folder}${name}.png`;
  const { width, height } = pngSize(readFileSync(path));
  return { path, width: width / SHOT_SCALE, height: height / SHOT_SCALE, caption };
}

/**
 * What each kind of account can do, for the opening. Checked against the app's rules:
 * `WriteAccessPolicy` and the screens each role reaches (docs/SPEC.md, ADR-0031).
 */
export const ACCOUNTS_TABLE = {
  caption: 'Qué puede hacer cada cuenta',
  head: ['', 'Solo lectura', 'Dueño', 'Administrador en turno', 'Superadmin'],
  rows: [
    ['Ver el libro, los balances, los turnos, las cuentas y la bitácora', 'Sí', 'Sí', 'Sí', 'Sí'],
    ['Descargar y compartir los reportes, recibos y estados de cuenta', 'Sí', 'Sí', 'Sí', 'Sí'],
    ['Ver la agenda de los vecinos y los servicios', '—', 'Sí', 'Sí', 'Sí'],
    ['Votar las reformas', '—', 'Sí, si su depto está activo', 'Sí', '—'],
    ['Guardar su conteo de la caja', '—', 'Sí', 'Sí', '—'],
    ['Anotar pagos y gastos en el libro', '—', '—', 'Sus dos meses', 'Cualquier mes'],
    ['Emitir los recibos', '—', '—', 'Sí', '—'],
    ['Cerrar los meses', '—', '—', 'Los suyos', 'Cualquiera'],
    ['Registrar la entrega del turno', '—', '—', 'Sí, al terminar el suyo', 'Sí'],
    ['Publicar avisos', '—', '—', 'Sí', 'Sí'],
    ['Mantener la agenda', '—', '—', 'Sí', '—'],
    ['Proponer reformas y cambios de la cuota', '—', '—', 'Sí', '—'],
    ['Reabrir un mes cerrado', '—', '—', '—', 'Sí'],
    ['Dar acceso a las cuentas', '—', '—', '—', 'Sí'],
    ['Empezar los libros y capturar el historial', '—', '—', '—', 'Sí'],
    ['Publicar los términos, programar las paletas', '—', '—', '—', 'Sí'],
  ],
} as const;

function opening(): Chapter {
  const paragraphs = [
    'DepAdmin lleva la administración del Edificio Correspondencia 63 en una app: el libro de ingresos y egresos de cada mes, los turnos de la administración, las cuentas de cada depto, los avisos, el reglamento y sus votaciones. Reemplaza el reporte en papel de cada mes, y lo sigue imprimiendo igual, en PDF.',
    `Se usa desde el navegador, en ${APP_ADDRESS}, en el celular, la tableta o la computadora. Cada depto tiene la cuenta de su dueño; además hay cuentas de solo lectura y la del superadmin.`,
    'Este manual va por partes, según tu cuenta. Todos empiezan por la primera, «Primeros pasos»; la segunda es para cualquiera que consulte las cuentas; la tercera, para cada dueño; la cuarta, para el dueño que lleva la administración; y la última, para el superadmin.',
    'Cada tarea va paso por paso. Lo que dice entre comillas, en negritas, como «Agregar», es el nombre de un botón o de una pantalla, tal como aparece en la app. Las capturas son de un celular con datos de ejemplo: los importes, las fechas y los nombres no son los del edificio.',
  ];
  return {
    id: 'before-you-start',
    title: 'Antes de empezar',
    blocks: [
      ...paragraphs.map((text): Block => ({ kind: 'paragraph', html: prose(text) })),
      { kind: 'table', table: ACCOUNTS_TABLE },
      {
        kind: 'tips',
        items: [
          'El administrador en turno es el dueño cuyo depto lleva la administración ese mes: cada depto la lleva dos meses, por turnos. Su cuenta es la de dueño; la app le da lo demás mientras le toca.',
          'El superadmin es un auxiliar: soporte técnico y casos especiales. Las decisiones del edificio son de quien administra y de las votaciones.',
          'La misma guía está en la app, en «Más» → «Ayuda», y se puede leer sin entrar.',
        ].map(prose),
      },
    ],
  };
}

function closing(edition: Edition): Chapter {
  const paragraphs = [
    `Este manual corresponde a la versión ${edition.version} de DepAdmin, y se generó el ${edition.date} desde su código: el texto es el mismo de la ayuda dentro de la app, y las capturas las toma la app sola, recorriendo cada paso con los nombres de sus botones. Cuando una pantalla cambia, se vuelve a generar.`,
    'Si algo de la app ya no coincide con lo que dice aquí, la ayuda en «Más» → «Ayuda» está al día; avísale al superadmin para que se genere de nuevo.',
    'DepAdmin es software libre, con licencia MIT. Su código es público: cualquiera puede revisar cómo calcula las cuotas, los saldos y los turnos. Lo explica «Más» → «Acerca de».',
  ];
  return {
    id: 'about-this-manual',
    title: 'Sobre este manual',
    blocks: paragraphs.map((text) => ({ kind: 'paragraph', html: prose(text) })),
  };
}

function chapterOf(topic: GuideTopic, number: string, folder: string): Chapter {
  const blocks: Block[] = [];
  if (topic.intro) blocks.push({ kind: 'paragraph', html: prose(topic.intro) });
  for (const section of topic.sections) {
    blocks.push({
      kind: 'steps',
      ...(section.heading && { heading: section.heading }),
      steps: section.steps.map((step) => ({
        html: prose(step.text),
        ...(step.shot && { figure: shot(step.shot, step.alt ?? '', folder) }),
      })),
    });
  }
  if (topic.tips) blocks.push({ kind: 'tips', items: topic.tips.map(prose) });
  return { id: `topic-${topic.slug}`, number, title: topic.title, summary: topic.summary, blocks };
}

function partOf(part: GuidePart, index: number, folder: string): Part {
  const number = index + 1;
  return {
    id: `part-${part.slug}`,
    number,
    title: part.title,
    audience: part.audience,
    intro: prose(part.intro),
    chapters: part.topics.map((topic, at) => chapterOf(topic, `${number}.${at + 1}`, folder)),
  };
}

/** The user manual, from the guide. */
export function userManual(edition: Edition, folder = SHOTS): Book {
  return {
    title: 'Manual de usuario',
    subtitle:
      'La administración del edificio en una app: el libro de cada mes, los turnos, las cuentas de cada depto, los avisos y el reglamento.',
    runningTitle: 'Manual de usuario · DepAdmin',
    edition,
    opening: [opening()],
    parts: GUIDE.map((part, index) => partOf(part, index, folder)),
    glossary: GLOSSARY,
    closing: closing(edition),
  };
}
