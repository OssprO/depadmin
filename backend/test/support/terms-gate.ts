import type { Actor, TermsGate } from '../../src/shared-kernel/index.js';

/** A `TermsGate` for specs: nobody has anything to accept until a spec says so. */
export class FakeTermsGate implements TermsGate {
  private readonly pending = new Set<string>();

  /** The user has (or no longer has) something to accept. */
  require(userId: string, pending = true): void {
    if (pending) this.pending.add(userId);
    else this.pending.delete(userId);
  }

  mustAccept(actor: Actor): Promise<boolean> {
    return Promise.resolve(this.pending.has(actor.userId));
  }
}
