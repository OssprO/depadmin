import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const DATABASE_URL = 'postgresql://depadmin:depadmin@localhost:5433/depadmin';
const JWT_SECRET = 'a-test-secret-that-is-long-enough-for-hs256';
const required = { DATABASE_URL, JWT_SECRET };

describe('validateEnv', () => {
  it('applies defaults when optional variables are missing', () => {
    expect(validateEnv(required)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      APP_VERSION: 'dev',
      DATABASE_URL,
      JWT_SECRET,
      LOGIN_ATTEMPTS_PER_MINUTE: 5,
      JOBS_ENABLED: true,
      HEALTHCHECKS_PING_URL: '',
      SMTP_HOST: '',
      SMTP_PORT: 465,
      SMTP_USER: '',
      SMTP_PASSWORD: '',
      EMAIL_FROM: 'DepAdmin <avisos@depadmin.localhost>',
      APP_URL: 'http://localhost:5173',
      EMAIL_DAILY_LIMIT: 90,
      FILES_DIR: 'var/files',
      FILES_MAX_TOTAL_MB: 2048,
      RECEIPT_SIGNING_KEY: '',
      RECEIPT_SIGNING_CERT: '',
      RECEIPT_TSA_URL: 'http://timestamp.digicert.com',
      TRUST_PROXY: [],
    });
  });

  it('takes the app address for email links without its trailing slash', () => {
    expect(validateEnv({ ...required, APP_URL: 'https://depadmin.osspro.site/' }).APP_URL).toBe(
      'https://depadmin.osspro.site',
    );
    expect(() => validateEnv({ ...required, APP_URL: 'depadmin.osspro.site' })).toThrow(/APP_URL/);
  });

  it('reads TRUST_PROXY as a list of proxies', () => {
    expect(
      validateEnv({ ...required, TRUST_PROXY: ' loopback, 172.16.0.0/12 ,' }).TRUST_PROXY,
    ).toEqual(['loopback', '172.16.0.0/12']);
  });

  it('reads JOBS_ENABLED as a boolean', () => {
    expect(validateEnv({ ...required, JOBS_ENABLED: 'false' }).JOBS_ENABLED).toBe(false);
    expect(() => validateEnv({ ...required, JOBS_ENABLED: 'maybe' })).toThrow(/JOBS_ENABLED/);
  });

  it('takes an https HEALTHCHECKS_PING_URL without its trailing slash', () => {
    expect(
      validateEnv({ ...required, HEALTHCHECKS_PING_URL: 'https://hc-ping.com/abc/' })
        .HEALTHCHECKS_PING_URL,
    ).toBe('https://hc-ping.com/abc');
    expect(() =>
      validateEnv({ ...required, HEALTHCHECKS_PING_URL: 'http://hc-ping.com/abc' }),
    ).toThrow(/HEALTHCHECKS_PING_URL/);
  });

  it('coerces PORT from string', () => {
    expect(validateEnv({ ...required, PORT: '8080' }).PORT).toBe(8080);
  });

  it('requires a PostgreSQL DATABASE_URL', () => {
    expect(() => validateEnv({ JWT_SECRET })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ JWT_SECRET, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
    expect(validateEnv({ JWT_SECRET, DATABASE_URL: 'postgres://x@db/app' }).DATABASE_URL).toBe(
      'postgres://x@db/app',
    );
  });

  it('requires a JWT secret long enough for HS256', () => {
    expect(() => validateEnv({ DATABASE_URL })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ DATABASE_URL, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('reports every invalid variable at once', () => {
    expect(() => validateEnv({ PORT: 'abc', LOG_LEVEL: 'loud' })).toThrow(/PORT[\s\S]*LOG_LEVEL/);
  });
});
