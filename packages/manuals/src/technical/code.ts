// What else the technical manual reads from the code: the modules and who imports whom, the
// environment variables, the scheduled jobs, the ADRs and the glossary of PLAN-ETAPA-1.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

// ── Modules ──────────────────────────────────────────────────────────────────────────────

export interface BackendModule {
  /** Its folder under backend/src/modules/. */
  readonly name: string;
  /** The modules its Nest module imports, by folder. */
  readonly imports: readonly string[];
  /** Whether it is `@Global()`: reached through ports, without importing it. */
  readonly global: boolean;
  /** Its driving adapters: HTTP controllers and scheduled jobs. */
  readonly controllers: number;
  readonly jobs: number;
}

/** The business modules and the imports between them, from each `<module>.module.ts`. */
export function readModules(modulesDir: string): BackendModule[] {
  const names = readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  return names.map((name) => {
    const text = readFileSync(join(modulesDir, name, `${name}.module.ts`), 'utf8');
    const imports = [...text.matchAll(/from '\.\.\/([\w-]+)\/[\w-]+\.module\.js'/g)]
      .map((match) => match[1]!)
      .filter((other) => names.includes(other));
    const count = (folder: string, suffix: string) => {
      try {
        return readdirSync(join(modulesDir, name, folder)).filter((file) => file.endsWith(suffix))
          .length;
      } catch {
        return 0;
      }
    };
    return {
      name,
      imports: [...new Set(imports)].sort(),
      global: /@Global\(\)/.test(text),
      controllers: count('http', '.controller.ts'),
      jobs: count('jobs', '.job.ts'),
    };
  });
}

/**
 * The modules in layers: each one above everything it imports, the lowest at 0. The graph
 * has no cycles (CLAUDE.md), and this fails if one appears.
 */
export function layersOf(modules: readonly BackendModule[]): Map<string, number> {
  const byName = new Map(modules.map((module) => [module.name, module]));
  const layers = new Map<string, number>();
  const visiting = new Set<string>();
  const layerOf = (name: string): number => {
    const known = layers.get(name);
    if (known !== undefined) return known;
    if (visiting.has(name)) throw new Error(`The modules import each other in a cycle at ${name}`);
    visiting.add(name);
    const below = byName.get(name)?.imports ?? [];
    const layer = below.length === 0 ? 0 : Math.max(...below.map(layerOf)) + 1;
    visiting.delete(name);
    layers.set(name, layer);
    return layer;
  };
  for (const module of modules) layerOf(module.name);
  return layers;
}

// ── Environment ──────────────────────────────────────────────────────────────────────────

export interface EnvVariable {
  readonly name: string;
  /** Its `.default(…)`, as written; null when it has none (it is required). */
  readonly fallback: string | null;
}

/** The variables of the `z.object({…})` in backend/src/platform/config/env.ts. */
export function readEnv(text: string): EnvVariable[] {
  const source = ts.createSourceFile('env.ts', text, ts.ScriptTarget.Latest, true);
  const found: EnvVariable[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'envSchema' &&
      node.initializer &&
      ts.isCallExpression(node.initializer)
    ) {
      const [shape] = node.initializer.arguments;
      if (shape && ts.isObjectLiteralExpression(shape)) {
        for (const property of shape.properties) {
          if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name)) continue;
          const fallback = /\.default\(([^)]*)\)/.exec(property.initializer.getText())?.[1];
          found.push({ name: property.name.text, fallback: fallback ?? null });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// ── Scheduled jobs ───────────────────────────────────────────────────────────────────────

export interface Job {
  readonly name: string;
  readonly cron: string;
  readonly module: string;
}

/** Every `@Cron('…', { name: '…' })` under backend/src/modules/<module>/jobs/. */
export function readJobs(modulesDir: string): Job[] {
  const jobs: Job[] = [];
  for (const module of readdirSync(modulesDir).sort()) {
    const folder = join(modulesDir, module, 'jobs');
    if (!existsSync(folder)) continue;
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.job.ts'))) {
      const text = readFileSync(join(modulesDir, module, 'jobs', file), 'utf8');
      for (const match of text.matchAll(/@Cron\('([^']+)',\s*\{\s*name:\s*'([^']+)'/g)) {
        jobs.push({ cron: match[1]!, name: match[2]!, module });
      }
    }
  }
  return jobs.sort((a, b) => a.name.localeCompare(b.name));
}

/** A cron expression in words, for the forms the jobs use; as written otherwise. */
export function cronInWords(cron: string): string {
  const [minute = '', hour = '', day, month, weekday] = cron.split(' ');
  const rest = [day, month, weekday].every((field) => field === '*');
  const every = /^\*\/(\d+)$/.exec(minute);
  if (every && hour === '*' && rest) return `Cada ${every[1]} minutos`;
  if (/^\d+$/.test(minute) && /^\d+$/.test(hour) && rest) {
    return `Todos los días a las ${hour}:${minute.padStart(2, '0')}`;
  }
  return cron;
}

// ── Decisions ────────────────────────────────────────────────────────────────────────────

export interface Decision {
  readonly number: string;
  readonly title: string;
  readonly status: string;
  readonly date: string;
  readonly file: string;
}

/** Each ADR's number, title, status and date, from its first lines. */
export function readDecisions(adrDir: string): Decision[] {
  return readdirSync(adrDir)
    .filter((file) => /^\d{4}-.+\.md$/.test(file))
    .sort()
    .map((file) => {
      const text = readFileSync(join(adrDir, file), 'utf8');
      const heading = /^# ADR-(\d{4}): (.+)$/m.exec(text);
      const meta = /^\*\*Estado:\*\* (.+?) · \*\*Fecha:\*\* (\S+)/m.exec(text);
      if (!heading || !meta) throw new Error(`${file} lacks its title, status or date`);
      return {
        number: heading[1]!,
        title: heading[2]!,
        status: meta[1]!.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'),
        date: meta[2]!,
        file,
      };
    });
}

/** The rows of the first Markdown table under a heading: business term → code. */
export function readGlossary(markdown: string, heading: string): { term: string; code: string }[] {
  const start = markdown.indexOf(heading);
  if (start < 0) throw new Error(`No heading «${heading}»`);
  const rows: { term: string; code: string }[] = [];
  let inTable = false;
  for (const line of markdown.slice(start).split('\n').slice(1)) {
    if (line.startsWith('|')) {
      inTable = true;
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
      if (cells.length >= 2 && !/^-+$/.test(cells[0]!) && cells[0] !== 'Negocio') {
        rows.push({ term: cells[0]!, code: cells[1]! });
      }
    } else if (inTable || line.startsWith('#')) {
      break;
    }
  }
  return rows;
}
