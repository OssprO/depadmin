import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { GenericContainer, Wait } from 'testcontainers';
import { API_PORT, BASE_URL, SUPERADMIN, WEB_PORT } from './accounts.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const backend = `${root}backend`;
const frontend = `${root}frontend`;

/**
 * The whole system as it runs in production: PostgreSQL 18 with the real migrations and
 * seed, the compiled API, and the built SPA served by `vite preview` (which proxies /api,
 * as nginx does in production). Its emails go to a Mailpit, whose API the tests read at
 * `MAILPIT_URL` (support/mailbox.ts). Returns a function that tears it all down.
 */
export async function startStack({
  apiPort = API_PORT,
  webPort = WEB_PORT,
}: { apiPort?: number; webPort?: number } = {}): Promise<() => Promise<void>> {
  for (const build of [`${backend}/dist/main.js`, `${frontend}/dist/index.html`]) {
    if (!existsSync(build)) throw new Error(`Missing ${build}: run "pnpm build" first.`);
  }

  const [database, mailpit] = await Promise.all([
    new PostgreSqlContainer('postgres:18-alpine').start(),
    new GenericContainer('axllent/mailpit:v1.34')
      .withExposedPorts(1025, 8025)
      .withWaitStrategy(Wait.forHttp('/livez', 8025))
      .start(),
  ]);
  // The tests' workers inherit it from the global setup. A spec's own stack (history.spec)
  // sets it in the worker while it runs, and gives the suite's back when it stops: otherwise
  // the specs after it would read a Mailpit that is gone.
  const suiteMailpit = process.env['MAILPIT_URL'];
  process.env['MAILPIT_URL'] = `http://${mailpit.getHost()}:${mailpit.getMappedPort(8025)}`;
  // The files uploaded during the run (ADR-0036), gone when the stack stops.
  const filesDir = mkdtempSync(join(tmpdir(), 'depadmin-e2e-files-'));
  const env = {
    ...process.env,
    FILES_DIR: filesDir,
    NODE_ENV: 'production',
    LOG_LEVEL: 'warn',
    PORT: String(apiPort),
    DATABASE_URL: database.getConnectionUri(),
    JWT_SECRET: 'browser-tests-secret-that-is-at-least-32-chars',
    JOBS_ENABLED: 'false',
    // Every test signs in from the same IP; the limit itself is covered by the API tests.
    LOGIN_ATTEMPTS_PER_MINUTE: '100',
    SUPERADMIN_USERNAME: SUPERADMIN.username,
    SUPERADMIN_PASSWORD: SUPERADMIN.password,
    API_URL: `http://localhost:${apiPort}`,
    SMTP_HOST: mailpit.getHost(),
    SMTP_PORT: String(mailpit.getMappedPort(1025)),
    APP_URL: webPort === WEB_PORT ? BASE_URL : `http://localhost:${webPort}`,
  };
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: backend,
    env,
    stdio: 'pipe',
  });
  execFileSync('pnpm', ['exec', 'tsx', 'prisma/seed.ts'], { cwd: backend, env, stdio: 'pipe' });

  const processes = [
    spawn('node', ['dist/main.js'], { cwd: backend, env, stdio: 'inherit' }),
    // Since Vite 8.4 a second preview of the same project refuses to start unless told to
    // bypass the lock; history.spec runs one beside the suite's, on its own port.
    spawn(
      'pnpm',
      ['exec', 'vite', 'preview', '--port', String(webPort), '--strictPort', '--bypass-lock'],
      { cwd: frontend, env, stdio: 'ignore' },
    ),
  ];

  const stop = async () => {
    for (const child of processes) child.kill();
    await Promise.all(processes.map(exited));
    await Promise.all([database.stop(), mailpit.stop()]);
    rmSync(filesDir, { recursive: true, force: true });
    if (suiteMailpit === undefined) delete process.env['MAILPIT_URL'];
    else process.env['MAILPIT_URL'] = suiteMailpit;
  };
  try {
    await waitFor(`http://localhost:${apiPort}/api/health`);
    await waitFor(`http://localhost:${webPort}/`);
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

async function waitFor(url: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${url} did not respond within ${timeoutMs} ms`);
}

function exited(child: ChildProcess): Promise<void> {
  return child.exitCode !== null
    ? Promise.resolve()
    : new Promise((resolve) => child.once('exit', () => resolve()));
}
