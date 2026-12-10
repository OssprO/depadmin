// The technical manual (phase 44b): the chapters written for it in docs/manual-tecnico/,
// the repository's own docs (deployment, operation, security), and what is read from the
// code each time it is printed (modules, data model, API, configuration, jobs, decisions).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Block, Book, Chapter, Edition, Part, Table } from '../book.ts';
import { escape, inline, prose } from '../html.ts';
import {
  type BackendModule,
  cronInWords,
  type Decision,
  type EnvVariable,
  type Job,
  layersOf,
  readDecisions,
  readEnv,
  readGlossary,
  readJobs,
  readModules,
} from './code.ts';
import { ENV, JOBS, MODELS, MODULES, ROUTES } from './descriptions.ts';
import { modulesDiagram } from './diagram.ts';
import { markdownChapter } from './markdown.ts';
import { readRoutes, type Route } from './routes.ts';
import { type DataModel, type Model, readDataModel } from './schema.ts';

/** The repository's root. */
export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** Where the manual goes, beside its source. */
export const TECHNICAL_MANUAL_PDF = `${ROOT}docs/manual-tecnico.pdf`;

/** Everything the manual reads from the repository. */
export interface Sources {
  readonly read: (path: string) => string;
  readonly modules: readonly BackendModule[];
  readonly routes: readonly Route[];
  readonly dataModel: DataModel;
  readonly env: readonly EnvVariable[];
  readonly jobs: readonly Job[];
  readonly decisions: readonly Decision[];
}

export function readSources(root = ROOT): Sources {
  const read = (path: string) => readFileSync(`${root}${path}`, 'utf8');
  return {
    read,
    modules: readModules(`${root}backend/src/modules`),
    routes: readRoutes(`${root}backend/src`),
    dataModel: readDataModel(read('backend/prisma/schema.prisma')),
    env: readEnv(read('backend/src/platform/config/env.ts')),
    jobs: readJobs(`${root}backend/src/modules`),
    decisions: readDecisions(`${root}docs/adr`),
  };
}

const code = (text: string) => `<code>${escape(text)}</code>`;
const html = (text: string): Block => ({ kind: 'html', html: text });

/** A chapter from a Markdown file of the repository, maybe followed by generated blocks. */
function fromMarkdown(
  sources: Sources,
  path: string,
  id: string,
  number: string,
  extra: readonly Block[] = [],
): Chapter {
  const chapter = markdownChapter(sources.read(path), path);
  return {
    id,
    number,
    title: chapter.title,
    summary: `Fuente: ${path}`,
    blocks: [html(`<div class="prose">${chapter.html}</div>`), ...extra],
  };
}

/** What a module is for, or a failure naming the module the manual does not describe. */
function describedModule(name: string): string {
  const text = MODULES[name];
  if (!text) throw new Error(`Describe the module «${name}» in technical/descriptions.ts`);
  return text;
}

function modulesBlocks(sources: Sources): Block[] {
  const layers = layersOf(sources.modules);
  const table: Table = {
    caption: 'Los módulos del backend',
    head: ['Módulo', 'Para qué', 'Importa', 'Rutas y trabajos'],
    rows: sources.modules.map((module) => [
      module.name,
      describedModule(module.name),
      module.imports.length > 0 ? module.imports.join(', ') : '—',
      `${module.controllers} ${module.controllers === 1 ? 'controlador' : 'controladores'}, ${module.jobs} ${module.jobs === 1 ? 'trabajo' : 'trabajos'}${module.global ? ' · global' : ''}`,
    ]),
  };
  return [html(modulesDiagram(sources.modules, layers)), { kind: 'table', table }];
}

function modelTable(model: Model, sources: Sources): string {
  const enums = new Set(sources.dataModel.enums.map((item) => item.name));
  const description = MODELS[model.name];
  if (!description)
    throw new Error(`Describe the table «${model.name}» in technical/descriptions.ts`);
  const rows = model.columns
    .map((column) => {
      const type = `${column.type}${column.optional ? '?' : ''}`;
      const notes = [...column.constraints, column.note].filter(Boolean).join(' · ');
      return `<tr><th scope="row">${code(column.column)}</th><td>${enums.has(column.type) ? `<em>${escape(type)}</em>` : escape(type)}</td><td>${escape(notes)}</td></tr>`;
    })
    .join('');
  const relations =
    model.relations.length > 0
      ? `<p class="relations">Se relaciona con: ${model.relations
          .map((relation) => `${code(relation.model)}${relation.many ? ' (varias)' : ''}`)
          .join(', ')}.</p>`
      : '';
  const keys =
    model.keys.length > 0
      ? `<p class="relations">Índices y llaves: ${model.keys.map(code).join(', ')}.</p>`
      : '';
  return `<section class="model"><h3>${code(model.table)} <span class="model-name">${escape(model.name)}</span></h3><p>${inline(description.text)}</p><table class="columns"><thead><tr><th scope="col">Columna</th><th scope="col">Tipo</th><th scope="col">Notas</th></tr></thead><tbody>${rows}</tbody></table>${relations}${keys}</section>`;
}

function dataModelBlocks(sources: Sources): Block[] {
  const byModule = new Map<string, Model[]>();
  for (const model of sources.dataModel.models) {
    const module = MODELS[model.name]?.module;
    if (!module) throw new Error(`Describe the table «${model.name}» in technical/descriptions.ts`);
    byModule.set(module, [...(byModule.get(module) ?? []), model]);
  }
  const sections = sources.modules
    .filter((module) => byModule.has(module.name))
    .map(
      (module) =>
        `<h3 class="group">Módulo ${code(module.name)}</h3>${byModule
          .get(module.name)!
          .map((model) => modelTable(model, sources))
          .join('')}`,
    );
  const enums: Table = {
    caption: 'Los enums de la base',
    head: ['Enum', 'Tipo en la base', 'Valores'],
    rows: sources.dataModel.enums.map((item) => [item.name, item.type, item.values.join(', ')]),
  };
  return [html(sections.join('')), { kind: 'table', table: enums }];
}

/** How a route is reached: public or with a session, before the terms, and its limit. */
export function accessOf(route: Route): string {
  const parts = [route.public ? 'Pública' : 'Con sesión'];
  if (route.beforeTerms) parts.push('antes de aceptar los términos');
  if (route.limit) {
    const count = route.limit.count ?? 'LOGIN_ATTEMPTS_PER_MINUTE';
    const per =
      route.limit.seconds === 3600
        ? 'por hora'
        : route.limit.seconds === 60
          ? 'por minuto'
          : `cada ${route.limit.seconds} s`;
    parts.push(`${count} ${per}`);
  }
  return parts.join(' · ');
}

function apiBlocks(sources: Sources): Block[] {
  const undescribed = sources.routes.filter((route) => !ROUTES[route.key]);
  if (undescribed.length > 0) {
    throw new Error(
      `Describe these routes in technical/descriptions.ts: ${undescribed.map((route) => route.key).join(', ')}`,
    );
  }
  const groups = new Map<string, Route[]>();
  for (const route of sources.routes)
    groups.set(route.module, [...(groups.get(route.module) ?? []), route]);
  const order = [...sources.modules.map((module) => module.name), 'platform'].filter((name) =>
    groups.has(name),
  );
  return order.map((name) =>
    html(
      `<section class="api-group"><h3 class="group">${name === 'platform' ? 'La plataforma' : `Módulo ${code(name)}`}</h3>${
        name === 'platform' ? '' : `<p>${inline(describedModule(name))}</p>`
      }<table class="routes"><thead><tr><th scope="col">Ruta</th><th scope="col">Qué hace</th></tr></thead><tbody>${groups
        .get(name)!
        .map(
          (route) =>
            `<tr><th scope="row"><span class="verb verb-${route.method.toLowerCase()}">${route.method}</span> ${code(route.path)}</th><td>${inline(ROUTES[route.key]!)}<span class="access">${escape(accessOf(route))}${route.schemas.length > 0 ? ` · valida ${route.schemas.map(code).join(', ')}` : ''}</span></td></tr>`,
        )
        .join('')}</tbody></table></section>`,
    ),
  );
}

function configurationBlocks(sources: Sources): Block[] {
  const env: Table = {
    caption: 'Las variables de entorno (backend/src/platform/config/env.ts)',
    head: ['Variable', 'Por omisión', 'Para qué'],
    rows: sources.env.map((variable) => {
      const text = ENV[variable.name];
      if (!text)
        throw new Error(`Describe the variable «${variable.name}» in technical/descriptions.ts`);
      return [variable.name, variable.fallback ?? 'obligatoria', text];
    }),
  };
  const jobs: Table = {
    caption: 'Los trabajos programados (hora de la Ciudad de México)',
    head: ['Trabajo', 'Cuándo', 'Módulo', 'Qué hace'],
    rows: sources.jobs.map((job) => {
      const text = JOBS[job.name];
      if (!text) throw new Error(`Describe the job «${job.name}» in technical/descriptions.ts`);
      return [job.name, cronInWords(job.cron), job.module, text];
    }),
  };
  return [
    { kind: 'table', table: env },
    { kind: 'table', table: jobs },
  ];
}

function decisionsBlocks(sources: Sources): Block[] {
  return [
    {
      kind: 'table',
      table: {
        caption: 'Las decisiones de arquitectura (docs/adr/)',
        head: ['ADR', 'Decisión', 'Estado', 'Fecha'],
        rows: sources.decisions.map((decision) => [
          decision.number,
          decision.title,
          decision.status,
          decision.date,
        ]),
      },
    },
  ];
}

const DOCS = 'docs/manual-tecnico/';

function parts(sources: Sources): Part[] {
  const chapter = (path: string, id: string, number: string, extra: readonly Block[] = []) =>
    fromMarkdown(sources, path, id, number, extra);
  return [
    {
      id: 'part-system',
      number: 1,
      title: 'El sistema',
      intro: prose(
        'Qué es DepAdmin, cómo está hecho y por qué: el stack, la arquitectura hexagonal, los módulos, las reglas del dominio que mandan en el diseño y el frontend.',
      ),
      chapters: [
        chapter(`${DOCS}01-que-es.md`, 'what-it-is', '1.1'),
        chapter(`${DOCS}02-arquitectura.md`, 'architecture', '1.2'),
        chapter(`${DOCS}03-modulos.md`, 'modules', '1.3', modulesBlocks(sources)),
        chapter(`${DOCS}04-dominio.md`, 'domain', '1.4'),
        chapter(`${DOCS}05-frontend.md`, 'frontend', '1.5'),
      ],
    },
    {
      id: 'part-data',
      number: 2,
      title: 'Los datos y la API',
      intro: prose(
        'Lo que se lee del código cada vez que se imprime este manual: las tablas de la base, las rutas de la API, las variables de entorno y los trabajos programados.',
      ),
      chapters: [
        chapter(`${DOCS}06-datos.md`, 'data', '2.1', dataModelBlocks(sources)),
        chapter(`${DOCS}07-api.md`, 'api', '2.2', apiBlocks(sources)),
        chapter(`${DOCS}08-configuracion.md`, 'configuration', '2.3', configurationBlocks(sources)),
      ],
    },
    {
      id: 'part-security',
      number: 3,
      title: 'La seguridad',
      intro: prose(
        'Cómo se protegen las cuentas, los datos y los libros, y la revisión contra OWASP ASVS con lo que se corrigió en cada fase.',
      ),
      chapters: [
        chapter(`${DOCS}09-seguridad.md`, 'security', '3.1'),
        chapter('docs/SEGURIDAD.md', 'asvs', '3.2'),
      ],
    },
    {
      id: 'part-operations',
      number: 4,
      title: 'El despliegue y la operación',
      intro: prose(
        'Cómo se instaló la app en el VPS, paso a paso, y qué hacer cuando algo pasa: los avisos, los respaldos, la restauración y los secretos.',
      ),
      chapters: [
        chapter('docs/DESPLIEGUE.md', 'deployment', '4.1'),
        chapter('docs/OPERACION.md', 'operation', '4.2'),
      ],
    },
    {
      id: 'part-development',
      number: 5,
      title: 'El desarrollo',
      intro: prose(
        'Cómo se prueba, cómo se contribuye y las decisiones que llevaron a la app a ser como es.',
      ),
      chapters: [
        chapter(`${DOCS}10-pruebas.md`, 'testing', '5.1'),
        chapter(`${DOCS}11-contribuir.md`, 'contributing', '5.2'),
        chapter(`${DOCS}12-decisiones.md`, 'decisions', '5.3', decisionsBlocks(sources)),
      ],
    },
  ];
}

function closing(edition: Edition, sources: Sources): Chapter {
  const paragraphs = [
    `Este manual corresponde a la versión ${edition.version} de DepAdmin, y se generó el ${edition.date} desde su repositorio con «pnpm manuals».`,
    `Los capítulos escritos a mano están en docs/manual-tecnico/, y el despliegue, la operación y la seguridad son los mismos documentos de docs/. Lo demás se leyó del código al imprimirlo: ${sources.modules.length} módulos, ${sources.dataModel.models.length} tablas y ${sources.dataModel.enums.length} enums, ${sources.routes.length} rutas, ${sources.env.length} variables de entorno, ${sources.jobs.length} trabajos programados y ${sources.decisions.length} decisiones.`,
    'Si algo del código cambia, se vuelve a imprimir; si una ruta, una tabla, una variable o un trabajo nuevo no tiene su descripción, las pruebas del paquete fallan hasta que la tenga.',
  ];
  return {
    id: 'about-this-manual',
    title: 'Sobre este manual',
    blocks: paragraphs.map((text): Block => ({ kind: 'paragraph', html: prose(text) })),
  };
}

/** The technical manual, from the repository. */
export function technicalManual(edition: Edition, sources = readSources()): Book {
  const opening = markdownChapter(
    sources.read(`${DOCS}00-antes-de-empezar.md`),
    `${DOCS}00-antes-de-empezar.md`,
  );
  return {
    title: 'Manual técnico',
    subtitle:
      'Cómo está hecho DepAdmin: arquitectura, datos, API, seguridad, despliegue, operación y desarrollo.',
    runningTitle: 'Manual técnico · DepAdmin',
    edition,
    opening: [
      {
        id: 'before-you-start',
        title: opening.title,
        blocks: [html(`<div class="prose">${opening.html}</div>`)],
      },
    ],
    parts: parts(sources),
    glossary: readGlossary(sources.read('docs/PLAN-ETAPA-1.md'), '## 3. Glosario').map((row) => ({
      term: row.term,
      meaning: row.code.replaceAll('`', ''),
    })),
    closing: closing(edition, sources),
  };
}
