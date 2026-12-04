import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  CLOCK,
  type Clock,
  TERMS_GATE,
  type TermsGate,
  type UnitNumber,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';
import { USER_REPOSITORY, type User, type UserRepository } from '../domain/index.js';
import { findUser } from './find-user.js';

@Injectable()
export class GetCurrentUser {
  constructor(@Inject(USER_REPOSITORY) private readonly users: UserRepository) {}

  execute(actor: Actor): Promise<User> {
    return findUser(this.users, actor.userId);
  }
}

/** Who is signed in, and whether it has yet to accept the terms (ADR-0042). */
@Injectable()
export class GetSignedInUser {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TERMS_GATE) private readonly terms: TermsGate,
  ) {}

  async execute(actor: Actor): Promise<{ user: User; mustAcceptTerms: boolean }> {
    const [user, mustAcceptTerms] = await Promise.all([
      findUser(this.users, actor.userId),
      this.terms.mustAccept(actor),
    ]);
    return { user, mustAcceptTerms };
  }
}

/** Every account, for the superadmin's user management screen. */
@Injectable()
export class ListUsers {
  private readonly policy = new WriteAccessPolicy();

  constructor(@Inject(USER_REPOSITORY) private readonly users: UserRepository) {}

  execute(actor: Actor): Promise<User[]> {
    this.policy.assertCanAdminister(actor);
    return this.users.findAll();
  }
}

/**
 * The deptos whose owner's account can sign in today (not disabled, not expired, with a
 * password): those who can answer a request to cover the shift (ADR-0045).
 */
@Injectable()
export class OwnersWhoCanSignIn {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<UnitNumber[]> {
    const today = this.clock.today();
    return (await this.users.findAll()).flatMap((user) =>
      user.role === 'OWNER' && user.unit && user.canSignInOn(today) ? [user.unit] : [],
    );
  }
}

/** How many days ahead the superadmin's home warns of an account about to expire. */
export const EXPIRY_WARNING_DAYS = 14;

/**
 * The accounts whose last day in falls within the next two weeks, today included, the
 * soonest first, and that are not disabled already: the superadmin's home lists them
 * (phase 41) so an access is extended or let go on purpose.
 */
@Injectable()
export class ListExpiringAccounts {
  private readonly policy = new WriteAccessPolicy();

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor): Promise<User[]> {
    this.policy.assertCanAdminister(actor);
    const today = this.clock.today();
    const last = today.plusDays(EXPIRY_WARNING_DAYS);
    return (await this.users.findAll())
      .filter(
        ({ expiresOn, disabled }) =>
          !disabled && expiresOn && !expiresOn.isBefore(today) && !expiresOn.isAfter(last),
      )
      .sort((a, b) => a.expiresOn!.compareTo(b.expiresOn!));
  }
}
