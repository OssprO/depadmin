// The API's routes, read from the backend's controllers with the TypeScript compiler: the
// technical manual lists every one, so a route added to the code shows up by itself.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

/** The global prefix that `configureApp()` sets. */
const PREFIX = '/api';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const METHODS: Readonly<Record<string, HttpMethod>> = {
  Get: 'GET',
  Post: 'POST',
  Put: 'PUT',
  Patch: 'PATCH',
  Delete: 'DELETE',
};

export interface Route {
  readonly method: HttpMethod;
  /** As the client calls it: «/api/months/:month/close». */
  readonly path: string;
  /** «GET /api/months/:month», the key of its description. */
  readonly key: string;
  /** Where it is declared, from the backend's src/: «modules/reports/http/…». */
  readonly file: string;
  /** The module of modules/<module>/, or «platform». */
  readonly module: string;
  /** Open without a session (`@Public()`). */
  readonly public: boolean;
  /** Works before accepting the terms of use (`@BeforeTerms()`). */
  readonly beforeTerms: boolean;
  /**
   * Its request limit: how many per how many seconds, from its `@Throttle`; a null count is
   * the default limit of a throttler guard with none, LOGIN_ATTEMPTS_PER_MINUTE.
   */
  readonly limit: { readonly count: number | null; readonly seconds: number } | null;
  /** The Zod schemas that validate its body and query. */
  readonly schemas: readonly string[];
}

/** Every *.controller.ts under a folder, specs aside. */
export function controllerFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.controller.ts'))
    .map((file) => file.replaceAll('\\', '/'))
    .sort();
}

const decoratorsOf = (node: ts.Node): readonly ts.Decorator[] =>
  (ts.canHaveDecorators(node) && ts.getDecorators(node)) || [];

function call(decorator: ts.Decorator): { name: string; args: readonly ts.Expression[] } | null {
  const expression = decorator.expression;
  if (!ts.isCallExpression(expression) || !ts.isIdentifier(expression.expression)) return null;
  return { name: expression.expression.text, args: expression.arguments };
}

const named = (decorators: readonly ts.Decorator[], name: string) =>
  decorators.map(call).find((found) => found?.name === name) ?? null;

/** A decorator's first argument as a path: '' when it has none. */
function pathArgument(args: readonly ts.Expression[]): string {
  const [first] = args;
  if (!first) return '';
  if (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) return first.text;
  throw new Error(`A route path that is not a string: ${first.getText()}`);
}

const join2 = (...parts: string[]) =>
  `/${parts
    .flatMap((part) => part.split('/'))
    .filter(Boolean)
    .join('/')}`;

/** `@Throttle({ default: { limit: 5, ttl: 3_600_000 } })`, read where it is written out. */
function limitOf(decorators: readonly ts.Decorator[], constants: ReadonlyMap<string, number>) {
  const throttle = named(decorators, 'Throttle');
  if (!throttle) return null;
  const text = throttle.args[0]?.getText() ?? '';
  const value = (key: string) => {
    const raw = new RegExp(`${key}:\\s*([\\w_]+)`).exec(text)?.[1] ?? '';
    const number = Number(raw.replaceAll('_', ''));
    return Number.isNaN(number) ? (constants.get(raw) ?? NaN) : number;
  };
  const count = value('limit');
  const ttl = value('ttl');
  if (Number.isNaN(count) || Number.isNaN(ttl)) {
    throw new Error(`A @Throttle the manual cannot read: ${text}`);
  }
  return { count, seconds: ttl / 1000 };
}

/** A number written out, or a product or sum of them (`60 * 60 * 1000`). */
function numberOf(node: ts.Expression, known: ReadonlyMap<string, number>): number {
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isIdentifier(node)) return known.get(node.text) ?? NaN;
  if (ts.isParenthesizedExpression(node)) return numberOf(node.expression, known);
  if (ts.isBinaryExpression(node)) {
    const [left, right] = [numberOf(node.left, known), numberOf(node.right, known)];
    if (node.operatorToken.kind === ts.SyntaxKind.AsteriskToken) return left * right;
    if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) return left + right;
  }
  return NaN;
}

/** Numeric constants of a file, such as RECEIPT_VERIFICATIONS_PER_MINUTE. */
function constantsOf(source: ts.SourceFile): Map<string, number> {
  const found = new Map<string, number>();
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const value = numberOf(node.initializer, found);
      if (!Number.isNaN(value)) found.set(node.name.text, value);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** `@UseGuards(ThrottlerGuard)` or the login's, which count requests. */
const guardedByThrottler = (decorators: readonly ts.Decorator[]) =>
  named(decorators, 'UseGuards')?.args.some((guard) => /Throttler/.test(guard.getText())) ?? false;

/** The schemas a handler's parameters validate with `new ZodValidationPipe(schema)`. */
function schemasOf(method: ts.MethodDeclaration): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'ZodValidationPipe'
    ) {
      const [schema] = node.arguments ?? [];
      if (schema && ts.isIdentifier(schema)) found.push(schema.text);
    }
    ts.forEachChild(node, visit);
  };
  for (const parameter of method.parameters) visit(parameter);
  return found;
}

/** The routes one controller file declares. */
export function routesIn(file: string, text: string): Route[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const constants = constantsOf(source);
  const module = /^modules\/([^/]+)\//.exec(file)?.[1] ?? 'platform';
  const routes: Route[] = [];
  for (const statement of source.statements) {
    if (!ts.isClassDeclaration(statement)) continue;
    const classDecorators = decoratorsOf(statement);
    const controller = named(classDecorators, 'Controller');
    if (!controller) continue;
    const base = pathArgument(controller.args);
    const classPublic = named(classDecorators, 'Public') !== null;
    for (const member of statement.members) {
      if (!ts.isMethodDeclaration(member)) continue;
      const decorators = decoratorsOf(member);
      const verb = decorators.map(call).find((found) => found && METHODS[found.name]);
      if (!verb) continue;
      const method = METHODS[verb.name]!;
      const path = join2(PREFIX, base, pathArgument(verb.args));
      routes.push({
        method,
        path,
        key: `${method} ${path}`,
        file,
        module,
        public: classPublic || named(decorators, 'Public') !== null,
        beforeTerms: named(decorators, 'BeforeTerms') !== null,
        limit:
          limitOf(decorators, constants) ??
          limitOf(classDecorators, constants) ??
          (guardedByThrottler(decorators) ? { count: null, seconds: 60 } : null),
        schemas: schemasOf(member),
      });
    }
  }
  return routes;
}

/** Every route of the backend whose src/ folder is given, in path order. */
export function readRoutes(src: string): Route[] {
  return controllerFiles(src)
    .flatMap((file) => routesIn(file, readFileSync(join(src, file), 'utf8')))
    .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}
