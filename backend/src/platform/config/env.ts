import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  APP_VERSION: z.string().min(1).default('dev'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Signs access tokens. Generate one with `openssl rand -base64 48`. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  /** Login attempts allowed per minute for each IP and username. */
  LOGIN_ATTEMPTS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(5),
  /** Scheduled jobs (opening the month when nobody did). Tests turn them off. */
  JOBS_ENABLED: z.stringbool().default(true),
  /**
   * The project's ping URL on healthchecks.io (`https://hc-ping.com/<ping key>`): each job
   * reports there how it went, under its own name (ADR-0030). Empty (the default) reports
   * nothing.
   */
  HEALTHCHECKS_PING_URL: z
    .union([z.literal(''), z.url({ protocol: /^https$/ })])
    .default('')
    .transform((url) => url.replace(/\/+$/, '')),
  /**
   * The SMTP server emails go out through (ADR-0033): `smtp.resend.com` in production,
   * `localhost` with Mailpit in development. Empty (the default) sends nothing: emails wait
   * in the outbox, and «¿Olvidaste tu contraseña?» is hidden.
   */
  SMTP_HOST: z.string().trim().default(''),
  /** 465 is TLS from the start; 587 (or any other) must upgrade with STARTTLS. */
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  /** Empty for a server without login (Mailpit). Resend's is `resend`. */
  SMTP_USER: z.string().default(''),
  /** Resend's API key. A secret: only in the VPS's `.env`. */
  SMTP_PASSWORD: z.string().default(''),
  /** Who the emails come from, as their recipients see it. */
  EMAIL_FROM: z.string().min(3).default('DepAdmin <avisos@depadmin.localhost>'),
  /** Where the links in the emails lead: the app's public address, without a final slash. */
  APP_URL: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:5173')
    .transform((url) => url.replace(/\/+$/, '')),
  /** Emails sent in any 24 hours, at most: under Resend's free 100 a day. */
  EMAIL_DAILY_LIMIT: z.coerce.number().int().min(1).max(10_000).default(90),
  /**
   * Where the uploaded files live (ADR-0036), relative to the API's working directory: a
   * Docker volume of their own in production (`/data/files`), outside the database.
   */
  FILES_DIR: z.string().trim().min(1).default('var/files'),
  /** The most all the kept files may add up to, in MB, so the VPS's disk never fills. */
  FILES_MAX_TOTAL_MB: z.coerce.number().int().min(1).max(100_000).default(2048),
  /**
   * The key the receipts are signed with (phase 32, ADR-0044): a PKCS#8 RSA private key in
   * PEM, or that file in base64 on one line. A secret: only in the VPS's `.env`. Empty (the
   * default) leaves the receipts unsigned. `docs/OPERACION.md` says how to make and renew it.
   */
  RECEIPT_SIGNING_KEY: z.string().trim().default(''),
  /** The key's X.509 certificate, in PEM or base64 like the key. */
  RECEIPT_SIGNING_CERT: z.string().trim().default(''),
  /**
   * The RFC 3161 timestamp authority that dates each signature. It receives only a hash.
   * Empty signs without a timestamp.
   */
  RECEIPT_TSA_URL: z
    .union([z.literal(''), z.url({ protocol: /^https?$/ })])
    .default('http://timestamp.digicert.com'),
  /**
   * The reverse proxies in front of the API, as Express' `trust proxy` list (addresses,
   * subnets or `loopback`, `linklocal`, `uniquelocal`), comma separated. The client's IP is
   * then the last address in X-Forwarded-For that none of them owns, which the login limit
   * counts. Empty (the default) trusts nobody: the IP is the socket's.
   */
  TRUST_PROXY: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Fails fast at boot with every invalid variable listed, instead of
 * surfacing a misconfiguration later as an obscure runtime error.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
