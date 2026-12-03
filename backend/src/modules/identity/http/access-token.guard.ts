import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type AuthenticatedRequest, BEFORE_TERMS, IS_PUBLIC } from '../../../platform/http/auth.js';
import {
  ForbiddenError,
  TERMS_GATE,
  type TermsGate,
  UnauthenticatedError,
} from '../../../shared-kernel/index.js';
import { ACCESS_TOKEN_SERVICE, type AccessTokenService } from '../domain/index.js';

/**
 * Global guard: every route needs `Authorization: Bearer <access token>` unless marked
 * @Public(). It establishes *who* is calling, and that they accepted the terms of use and
 * the privacy notice, which is a condition of using the API at all (ADR-0042) rather than a
 * rule of any one action. *What* they may do (superadmin only, write windows) is decided by
 * the use cases through the domain policies, so the rules hold whichever adapter calls them.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ACCESS_TOKEN_SERVICE) private readonly accessTokens: AccessTokenService,
    @Inject(TERMS_GATE) private readonly terms: TermsGate,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    const actor = scheme === 'Bearer' && token ? await this.accessTokens.verify(token) : null;
    if (!actor) {
      throw new UnauthenticatedError('UNAUTHENTICATED', 'A valid access token is required');
    }
    request.actor = actor;
    const beforeTerms = this.reflector.getAllAndOverride<boolean | undefined>(BEFORE_TERMS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!beforeTerms && (await this.terms.mustAccept(actor))) {
      throw new ForbiddenError(
        'TERMS_NOT_ACCEPTED',
        'Accept the terms of use and the privacy notice first',
      );
    }
    return true;
  }
}
