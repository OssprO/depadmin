// The modules in layers, as an SVG drawn here: each module above the ones it imports, with
// a line to each. Plain shapes and text, so the PDF keeps it sharp and searchable.
import { escape } from '../html.ts';
import type { BackendModule } from './code.ts';

const WIDTH = 170;
const BOX = { width: 19, height: 7 };
const ROW = 17;
const MARGIN = 4;

/**
 * The modules of each layer, in an order with few crossing lines: a few sweeps that sort
 * each row by the mean place of the modules it connects to in the row before (the
 * barycenter heuristic), down and up.
 */
export function orderedRows(
  modules: readonly BackendModule[],
  layers: ReadonlyMap<string, number>,
  top: number,
): string[][] {
  const rows = Array.from({ length: top + 1 }, (_, layer) =>
    modules.filter((module) => layers.get(module.name) === layer).map((module) => module.name),
  );
  const links = new Map<string, string[]>();
  for (const module of modules) {
    for (const target of module.imports) {
      links.set(module.name, [...(links.get(module.name) ?? []), target]);
      links.set(target, [...(links.get(target) ?? []), module.name]);
    }
  }
  const sortBy = (row: string[], reference: readonly string[]) => {
    const place = (name: string) => {
      const near = (links.get(name) ?? [])
        .map((other) => reference.indexOf(other))
        .filter((index) => index >= 0);
      return near.length === 0
        ? row.indexOf(name) * (reference.length / Math.max(row.length, 1))
        : near.reduce((sum, index) => sum + index, 0) / near.length;
    };
    const places = new Map(row.map((name) => [name, place(name)]));
    row.sort((a, b) => places.get(a)! - places.get(b)! || a.localeCompare(b));
  };
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let layer = top - 1; layer >= 0; layer--) sortBy(rows[layer]!, rows[layer + 1]!);
    for (let layer = 1; layer <= top; layer++) sortBy(rows[layer]!, rows[layer - 1]!);
  }
  return rows;
}

/** The diagram, in millimetres; the lowest layer at the bottom. */
export function modulesDiagram(
  modules: readonly BackendModule[],
  layers: ReadonlyMap<string, number>,
) {
  const top = Math.max(...layers.values());
  const rows = orderedRows(modules, layers, top);
  const widest = Math.max(...rows.map((row) => row.length));
  const gap = Math.min(3, (WIDTH - widest * BOX.width) / Math.max(widest - 1, 1));
  const position = new Map<string, { x: number; y: number }>();
  rows.forEach((row, layer) => {
    const span = row.length * BOX.width + (row.length - 1) * gap;
    const start = (WIDTH - span) / 2;
    const y = MARGIN + (top - layer) * ROW;
    row.forEach((name, index) => position.set(name, { x: start + index * (BOX.width + gap), y }));
  });
  const height = MARGIN * 2 + top * ROW + BOX.height;

  const lines = modules.flatMap((module) =>
    module.imports.map((target) => {
      const from = position.get(module.name)!;
      const to = position.get(target)!;
      return `<line x1="${(from.x + BOX.width / 2).toFixed(1)}" y1="${(from.y + BOX.height).toFixed(1)}" x2="${(to.x + BOX.width / 2).toFixed(1)}" y2="${to.y.toFixed(1)}"/>`;
    }),
  );
  const boxes = modules.map((module) => {
    const { x, y } = position.get(module.name)!;
    return (
      `<g class="${module.global ? 'global' : ''}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${BOX.width}" height="${BOX.height}" rx="1"/>` +
      `<text x="${(x + BOX.width / 2).toFixed(1)}" y="${(y + BOX.height / 2 + 1).toFixed(1)}">${escape(module.name)}</text></g>`
    );
  });
  return (
    `<figure class="diagram"><svg viewBox="0 0 ${WIDTH} ${height.toFixed(1)}" width="${WIDTH}mm" height="${height.toFixed(1)}mm" role="img" aria-label="Los módulos del backend en capas, cada uno sobre los que importa">` +
    `<g class="edges">${lines.join('')}</g>${boxes.join('')}</svg>` +
    `<figcaption>Cada módulo, sobre los que importa; una línea por importación. Con borde punteado, los globales: además responden un puerto que otros módulos usan sin importarlos.</figcaption></figure>`
  );
}
