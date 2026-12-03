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
