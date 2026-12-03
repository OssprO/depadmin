import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../src/platform/config/env.js';

/** A `ConfigService` answering these values, and the default for anything else. */
export function configOf(values: Partial<Env>): ConfigService<Env, true> {
  return {
    get: (name: keyof Env) => values[name],
  } as unknown as ConfigService<Env, true>;
}

/** What the PDF renderer reads: the app's address for the receipts' QR codes. */
export const rendererConfig = configOf({ APP_URL: 'https://depadmin.test' });
