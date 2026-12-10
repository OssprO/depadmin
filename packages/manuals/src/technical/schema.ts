// The data model, read from backend/prisma/schema.prisma: every table with its columns,
// and every enum with its values. Prisma's own syntax is regular enough to read by lines.

export interface Column {
  /** The field's name in the code. */
  readonly field: string;
  /** Its name in the database (`@map`), or the field's. */
  readonly column: string;
  /** «String», «Int?», «MovementCategory»… as the schema writes it. */
  readonly type: string;
  readonly optional: boolean;
  /** `@id`, `@unique`, `@default(…)` and `@updatedAt`, in words for the manual. */
  readonly constraints: readonly string[];
  /** The schema's `///` comment on it. */
  readonly note: string;
}

export interface Relation {
  readonly field: string;
  readonly model: string;
  readonly many: boolean;
}

export interface Model {
  readonly name: string;
  /** Its table (`@@map`), or the model's name. */
  readonly table: string;
  readonly note: string;
  readonly columns: readonly Column[];
  readonly relations: readonly Relation[];
  /** `@@unique`, `@@index` and `@@id`, as written. */
  readonly keys: readonly string[];
}

export interface Enum {
  readonly name: string;
  /** Its type in the database (`@@map`), or the enum's name. */
  readonly type: string;
  readonly note: string;
  readonly values: readonly string[];
}

export interface DataModel {
  readonly models: readonly Model[];
  readonly enums: readonly Enum[];
}

/** A block of the schema: its kind, name, the `///` lines before it and its body lines. */
interface Block {
  readonly kind: string;
  readonly name: string;
  readonly note: string;
  readonly lines: readonly string[];
}

function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let notes: string[] = [];
  let open: { kind: string; name: string; note: string; lines: string[] } | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (open) {
      if (line === '}') {
        blocks.push(open);
        open = null;
      } else {
        open.lines.push(line);
      }
      continue;
    }
    const start = /^(model|enum|generator|datasource|view|type)\s+(\w+)\s*\{$/.exec(line);
    if (start) {
      open = { kind: start[1]!, name: start[2]!, note: notes.join(' '), lines: [] };
      notes = [];
    } else if (line.startsWith('///')) {
      notes.push(line.slice(3).trim());
    } else if (line !== '' && !line.startsWith('//')) {
      notes = [];
    }
  }
  return blocks;
}

const mapOf = (lines: readonly string[]) =>
  lines.map((line) => /^@@map\("([^"]+)"\)/.exec(line)?.[1]).find(Boolean);

/** An attribute's words for the manual. */
function constraintsOf(attributes: string): string[] {
  const found: string[] = [];
  if (/@id\b/.test(attributes)) found.push('clave');
  if (/@unique\b/.test(attributes)) found.push('única');
  const fallback = /@default\(((?:[^()]|\([^()]*\))*)\)/.exec(attributes)?.[1];
  if (fallback !== undefined) found.push(`por omisión ${fallback}`);
  if (/@updatedAt\b/.test(attributes)) found.push('se actualiza sola');
  return found;
}

function modelOf(block: Block, models: ReadonlySet<string>): Model {
  const columns: Column[] = [];
  const relations: Relation[] = [];
  const keys: string[] = [];
  let notes: string[] = [];
  for (const line of block.lines) {
    if (line.startsWith('///')) {
      notes.push(line.slice(3).trim());
      continue;
    }
    if (line.startsWith('@@')) {
      if (!line.startsWith('@@map')) keys.push(line);
      notes = [];
      continue;
    }
    const field = /^(\w+)\s+([\w]+)(\[\])?(\?)?\s*(.*)$/.exec(line);
    if (!field) {
      notes = [];
      continue;
    }
    const [, name = '', type = '', list, optional, attributes = ''] = field;
    if (models.has(type)) {
      relations.push({ field: name, model: type, many: list !== undefined });
    } else {
      columns.push({
        field: name,
        column: /@map\("([^"]+)"\)/.exec(attributes)?.[1] ?? name,
        type: `${type}${list ?? ''}`,
        optional: optional !== undefined,
        constraints: constraintsOf(attributes),
        note: notes.join(' '),
      });
    }
    notes = [];
  }
  return {
    name: block.name,
    table: mapOf(block.lines) ?? block.name,
    note: block.note,
    columns,
    relations,
    keys,
  };
}

/** The models and enums of a Prisma schema, in the order it declares them. */
export function readDataModel(text: string): DataModel {
  const blocks = blocksOf(text);
  const modelNames = new Set(blocks.filter((b) => b.kind === 'model').map((b) => b.name));
  return {
    models: blocks.filter((b) => b.kind === 'model').map((b) => modelOf(b, modelNames)),
    enums: blocks
      .filter((b) => b.kind === 'enum')
      .map((b) => ({
        name: b.name,
        type: mapOf(b.lines) ?? b.name,
        note: b.note,
        values: b.lines.filter((line) => /^\w+$/.test(line)),
      })),
  };
}
