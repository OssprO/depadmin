import { describe, expect, it } from 'vitest';
import { renderBook } from '../layout.ts';
import { cronInWords, layersOf, readGlossary } from './code.ts';
import { ENV, JOBS, MODELS, MODULES, ROUTES } from './descriptions.ts';
import { modulesDiagram } from './diagram.ts';
import { codeFontSize, markdownChapter, REPOSITORY_URL, resolveLink } from './markdown.ts';
import { routesIn } from './routes.ts';
import { readDataModel } from './schema.ts';
import { accessOf, readSources, technicalManual } from './technical-manual.ts';

const sources = readSources();
const sorted = (keys: Iterable<string>) => [...keys].sort();

describe('what the technical manual describes', () => {
  // Fails when the code gains something the manual does not say: describe it in
  // descriptions.ts, in Spanish. Fails too when the manual describes what is gone.
  it('has a line for every route of the API, and none left over', () => {
    expect(sources.routes.length).toBeGreaterThan(100);
    expect(sorted(Object.keys(ROUTES))).toEqual(sorted(sources.routes.map((route) => route.key)));
  });

  it('has a line for every module, table, environment variable and job', () => {
    expect(sorted(Object.keys(MODULES))).toEqual(sorted(sources.modules.map((m) => m.name)));
    expect(sorted(Object.keys(MODELS))).toEqual(
      sorted(sources.dataModel.models.map((m) => m.name)),
    );
    expect(sorted(Object.keys(ENV))).toEqual(sorted(sources.env.map((variable) => variable.name)));
    expect(sorted(Object.keys(JOBS))).toEqual(sorted(sources.jobs.map((job) => job.name)));
  });

  it('puts every table under a module that exists', () => {
    const modules = new Set(sources.modules.map((module) => module.name));
    expect(Object.values(MODELS).filter((model) => !modules.has(model.module))).toEqual([]);
  });

  it('reads every ADR with its number, status and date', () => {
    const numbers = sources.decisions.map((decision) => Number(decision.number));
    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    for (const decision of sources.decisions) {
      expect(decision.status).not.toBe('');
      expect(decision.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe('the routes', () => {
  const controller = `
    const VERIFICATIONS_PER_MINUTE = 10;
    const HOUR_MS = 60 * 60 * 1000;
    @Public()
    @Controller('receipts')
    export class ReceiptsController {
      @Get('verify')
      @UseGuards(ThrottlerGuard)
      @Throttle({ default: { limit: VERIFICATIONS_PER_MINUTE, ttl: 60_000 } })
      async verify(@Query(new ZodValidationPipe(verifySchema)) query: Query) {}
    }
    @Controller('auth')
    export class AuthController {
      @Post('login')
      @UseGuards(LoginThrottlerGuard)
      async login(@Body(new ZodValidationPipe(loginSchema)) body: Login) {}
      @BeforeTerms()
      @Get('me')
      async me() {}
      @Post('password-recovery')
      @Throttle({ default: { limit: 5, ttl: HOUR_MS } })
      async recover() {}
      helper() {}
    }`;
  const routes = routesIn('modules/identity/http/auth.controller.ts', controller);

  it('reads each route with the global prefix, its access, its limit and its contract', () => {
    expect(routes).toEqual([
      expect.objectContaining({
        key: 'GET /api/receipts/verify',
        module: 'identity',
        public: true,
        limit: { count: 10, seconds: 60 },
        schemas: ['verifySchema'],
      }),
      expect.objectContaining({
        key: 'POST /api/auth/login',
        public: false,
        limit: { count: null, seconds: 60 },
        schemas: ['loginSchema'],
      }),
      expect.objectContaining({ key: 'GET /api/auth/me', beforeTerms: true, limit: null }),
      expect.objectContaining({
        key: 'POST /api/auth/password-recovery',
        limit: { count: 5, seconds: 3600 },
      }),
    ]);
  });

  it('says how each one is reached, in words', () => {
    expect(routes.map(accessOf)).toEqual([
      'Pública · 10 por minuto',
      'Con sesión · LOGIN_ATTEMPTS_PER_MINUTE por minuto',
      'Con sesión · antes de aceptar los términos',
      'Con sesión · 5 por hora',
    ]);
  });

  it('refuses a limit it cannot read, rather than printing a wrong one', () => {
    const odd = `@Controller('x') export class X { @Get() @Throttle({ default: { limit: env.LIMIT, ttl: 1 } }) async a() {} }`;
    expect(() => routesIn('modules/x/http/x.controller.ts', odd)).toThrow(/cannot read/);
  });
});

describe('the data model', () => {
  const schema = `
/// A depto of the building.
model Unit {
  number    Int      @id
  /// Who owns it, as the report prints it.
  ownerName String?  @map("owner_name")
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz
  movements CashMovement[]
  @@map("unit")
}

model CashMovement {
  id         String  @id @db.Uuid
  unitNumber Int?    @map("unit_number")
  unit       Unit?   @relation(fields: [unitNumber], references: [number])
  @@index([unitNumber])
  @@map("cash_movement")
}

/// How a row moves money.
enum MovementCategory {
  UNIT_PAYMENT
  GARBAGE
  @@map("movement_category")
}`;
  const model = readDataModel(schema);

  it('reads each table with its columns, notes, relations and keys', () => {
    expect(model.models.map((item) => `${item.name}:${item.table}`)).toEqual([
      'Unit:unit',
      'CashMovement:cash_movement',
    ]);
    const [unit, movement] = model.models;
    expect(unit!.note).toBe('A depto of the building.');
    expect(unit!.columns).toEqual([
      {
        field: 'number',
        column: 'number',
        type: 'Int',
        optional: false,
        constraints: ['clave'],
        note: '',
      },
      {
        field: 'ownerName',
        column: 'owner_name',
        type: 'String',
        optional: true,
        constraints: [],
        note: 'Who owns it, as the report prints it.',
      },
      {
        field: 'createdAt',
        column: 'created_at',
        type: 'DateTime',
        optional: false,
        constraints: ['por omisión now()'],
        note: '',
      },
    ]);
    expect(unit!.relations).toEqual([{ field: 'movements', model: 'CashMovement', many: true }]);
    expect(movement!.relations).toEqual([{ field: 'unit', model: 'Unit', many: false }]);
    expect(movement!.keys).toEqual(['@@index([unitNumber])']);
  });

  it('reads each enum with its values and its type in the database', () => {
    expect(model.enums).toEqual([
      {
        name: 'MovementCategory',
        type: 'movement_category',
        note: 'How a row moves money.',
        values: ['UNIT_PAYMENT', 'GARBAGE'],
      },
    ]);
  });
});

describe('the modules', () => {
  const module = (name: string, imports: string[], global = false) => ({
    name,
    imports,
    global,
    controllers: 1,
    jobs: 0,
  });

  it('puts each module above everything it imports', () => {
    const layers = layersOf([
      module('units', []),
      module('billing', ['units']),
      module('reports', ['billing', 'units'], true),
    ]);
    expect([...layers]).toEqual([
      ['units', 0],
      ['billing', 1],
      ['reports', 2],
    ]);
  });

  it('fails on a cycle, which the architecture forbids', () => {
    expect(() => layersOf([module('a', ['b']), module('b', ['a'])])).toThrow(/cycle/);
  });

  it('draws every module, the global ones dashed', () => {
    const modules = [module('units', []), module('reports', ['units'], true)];
    const svg = modulesDiagram(modules, layersOf(modules));
    expect(svg).toContain('>units</text>');
    expect(svg).toContain('<g class="global">');
    expect(svg.match(/<line /g)).toHaveLength(1);
  });
});

describe('the configuration and the decisions', () => {
  it('writes the jobs’ schedules in words', () => {
    expect(cronInWords('5 0 * * *')).toBe('Todos los días a las 0:05');
    expect(cronInWords('0 9 * * *')).toBe('Todos los días a las 9:00');
    expect(cronInWords('*/10 * * * *')).toBe('Cada 10 minutos');
    expect(cronInWords('0 9 1 * *')).toBe('0 9 1 * *');
  });

  it('reads the glossary from its table, and stops at the next heading', () => {
    const plan = [
      '## 3. Glosario',
      '',
      '| Negocio | Código |',
      '| ------- | ------ |',
      '| Depto   | `Unit` |',
      '| Turno   | `Shift` |',
      '',
      '## 4. Otra cosa',
      '| No | Esto |',
    ].join('\n');
    expect(readGlossary(plan, '## 3. Glosario')).toEqual([
      { term: 'Depto', code: '`Unit`' },
      { term: 'Turno', code: '`Shift`' },
    ]);
  });
});

describe('the Markdown', () => {
  it('takes its title from the «#» heading and puts the others a level below', () => {
    const chapter = markdownChapter(
      '# Operación\n\n## 1. Las cuentas\n\nTexto.\n',
      'docs/OPERACION.md',
    );
    expect(chapter.title).toBe('Operación');
    expect(chapter.html).toContain('<h3>1. Las cuentas</h3>');
    expect(chapter.html).not.toContain('Operación');
  });

  it('leads a link to a file of the repository to GitHub, and keeps the others', () => {
    expect(resolveLink('adr/0030-operacion.md', 'docs/OPERACION.md')).toBe(
      `${REPOSITORY_URL}/blob/main/docs/adr/0030-operacion.md`,
    );
    expect(
      resolveLink('../adr/0002-arquitectura-hexagonal.md#decisión', 'docs/manual-tecnico/x.md'),
    ).toBe(`${REPOSITORY_URL}/blob/main/docs/adr/0002-arquitectura-hexagonal.md#decisión`);
    expect(resolveLink('https://restic.net', 'docs/x.md')).toBe('https://restic.net');
    expect(resolveLink('#arriba', 'docs/x.md')).toBeNull();
  });

  it('shrinks a code block until its longest line fits, so a diagram keeps its shape', () => {
    expect(codeFontSize('pnpm install')).toBe(8);
    expect(codeFontSize('x'.repeat(100))).toBe(7.3);
    expect(codeFontSize('x'.repeat(400))).toBe(6);
    const chapter = markdownChapter('# T\n\n```bash\na <b>\n```\n', 'docs/x.md');
    expect(chapter.html).toContain('<pre style="font-size: 8pt"><code>a &lt;b&gt;</code></pre>');
  });

  it('shows raw HTML as text, never runs it', () => {
    const chapter = markdownChapter('# T\n\n<script>alert(1)</script>\n', 'docs/x.md');
    expect(chapter.html).not.toContain('<script>');
    expect(chapter.html).toContain('&lt;script&gt;');
  });
});

describe('the technical manual', () => {
  const book = technicalManual({ version: '1.13.0', date: '10 de diciembre de 2026' }, sources);
  const html = renderBook(book, { css: '', fonts: [], pages: null });

  it('has its five parts, with what is read from the code inside', () => {
    expect(book.parts.map((part) => part.title)).toEqual([
      'El sistema',
      'Los datos y la API',
      'La seguridad',
      'El despliegue y la operación',
      'El desarrollo',
    ]);
    expect(html).toContain('<code>/api/months/:month/close</code>');
    expect(html).toContain('<code>cash_movement</code>');
    expect(html).toContain('LOGIN_ATTEMPTS_PER_MINUTE');
    expect(html).toContain('open-current-month');
    expect(html).toContain('Los manuales se imprimen desde el repositorio');
  });

  it('includes the deployment, the operation and the security as they are in docs/', () => {
    for (const title of ['Despliegue en el VPS', 'Operación: qué hacer cuando algo pasa']) {
      expect(book.parts.flatMap((part) => part.chapters.map((chapter) => chapter.title))).toContain(
        title,
      );
    }
  });

  it('translates the business to the code in its glossary', () => {
    expect(book.glossary).toContainEqual({ term: 'Depto', meaning: 'Unit' });
  });

  it('never says the app is made in Mexico, like the other documents', () => {
    expect(html).not.toMatch(/Hecho en México/i);
  });
});
