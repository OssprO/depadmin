import type { Actor } from './actor.js';

/**
 * Port: whether an account has yet to accept the platform's terms of use or privacy notice
 * (phase 42, ADR-0042). Until it does, the API answers it 403 `TERMS_NOT_ACCEPTED`. The
 * legal module answers it; identity asks, for every request and every session it issues,
 * without importing it, since legal reads identity's users (cycle-free, like `MonthLedger`).
 */
export interface TermsGate {
  mustAccept(actor: Actor): Promise<boolean>;
}

export const TERMS_GATE = Symbol('TermsGate');
