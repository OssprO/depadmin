import { Inject, Injectable } from '@nestjs/common';
import {
  type Actor,
  AUDIT_TRAIL,
  type AuditTrail,
  CLOCK,
  type Clock,
  creationOf,
  NotFoundError,
  type TermsGate,
  UNIT_OF_WORK,
  type UnitOfWork,
  WriteAccessPolicy,
} from '../../../shared-kernel/index.js';
import { ListUsers, type User } from '../../identity/application/index.js';
import {
  type Acceptance,
  acceptancesOf,
  LEGAL_REPOSITORY,
  type LegalDocument,
  type LegalDraft,
  type LegalRepository,
  type LegalVersion,
  mustAcceptTerms,
  nextVersion,
  pendingVersions,
  type ReadVersion,
} from '../domain/index.js';
import { LEGAL_ACCEPTANCE_AUDIT, LEGAL_VERSION_AUDIT, LegalAuditAction } from './legal-audit.js';

/** A document's version in force (null before the first) and all of them, newest first. */
export interface LegalDocumentView {
  readonly document: LegalDocument;
  readonly current: LegalVersion | null;
  readonly versions: readonly LegalVersion[];
}

/** Public, as the guide: anyone may read what they are asked to accept, before signing in. */
@Injectable()
export class GetLegalDocument {
  constructor(@Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository) {}

  async execute(document: LegalDocument): Promise<LegalDocumentView> {
    const versions = (await this.legal.versions(document)).reverse();
    return { document, current: versions[0] ?? null, versions };
  }
}

/** Any version, as it was published. Public. */
@Injectable()
export class GetLegalVersion {
  constructor(@Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository) {}

  async execute(document: LegalDocument, number: number): Promise<LegalVersion> {
    const version = await this.legal.version(document, number);
    if (!version) {
      throw new NotFoundError('LEGAL_VERSION_NOT_FOUND', `${document} has no version ${number}`);
    }
    return version;
  }
}

/**
 * The superadmin publishes a version, as the one responsible for the software: these are
 * not decisions of the building, so they are not voted (ADR-0042). Every other account
 * accepts it before it goes on using the app. Audited, with the whole text.
 */
@Injectable()
export class PublishLegalVersion {
  private readonly policy = new WriteAccessPolicy();

  constructor(
    @Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, document: LegalDocument, draft: LegalDraft): Promise<LegalVersion> {
    this.policy.assertCanAdminister(actor);
    return this.unitOfWork.run(async () => {
      await this.legal.lock();
      const current = (await this.legal.versions(document)).at(-1) ?? null;
      const version = nextVersion(document, current, draft, actor, this.clock.now());
      await this.legal.add(version);
      await this.audit.record(
        actor,
        creationOf(LEGAL_VERSION_AUDIT, LegalAuditAction.PUBLISHED, version),
      );
      return version;
    });
  }
}

/** A version to accept, with the one accepted before to show what changed. */
export interface PendingVersion {
  readonly current: LegalVersion;
  readonly accepted: LegalVersion | null;
}

/** What the account asking has yet to accept, terms first; nothing for the superadmin. */
@Injectable()
export class GetTermsStatus {
  constructor(@Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository) {}

  async execute(actor: Actor): Promise<PendingVersion[]> {
    if (!mustAcceptTerms(actor)) return [];
    const [current, accepted] = await Promise.all([
      this.legal.current(),
      this.legal.acceptedBy(actor.userId),
    ]);
    return Promise.all(
      pendingVersions(actor, current, accepted).map(async (version) => {
        const before = accepted.get(version.document);
        return {
          current: version,
          accepted: before ? await this.legal.version(version.document, before) : null,
        };
      }),
    );
  }
}

/**
 * «Acepto»: the account accepts the versions it read, each recorded with the moment and in
 * the audit log. The account stays signed in either way; «No acepto» only signs out.
 */
@Injectable()
export class AcceptTerms {
  constructor(
    @Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, read: readonly ReadVersion[]): Promise<Acceptance[]> {
    return this.unitOfWork.run(async () => {
      const [current, accepted] = await Promise.all([
        this.legal.current(),
        this.legal.acceptedBy(actor.userId),
      ]);
      const acceptances = acceptancesOf(actor, read, current, accepted, this.clock.now());
      await this.legal.accept(acceptances);
      for (const acceptance of acceptances) {
        await this.audit.record(
          actor,
          creationOf(LEGAL_ACCEPTANCE_AUDIT, LegalAuditAction.ACCEPTED, acceptance),
        );
      }
      return acceptances;
    });
  }
}

/** An account, with the latest version of each document it accepted. */
export interface AccountAcceptances {
  readonly user: User;
  readonly accepted: ReadonlyMap<LegalDocument, Acceptance>;
}

/** Who accepted which version, every account but the superadmin's. Only the superadmin's. */
@Injectable()
export class ListLegalAcceptances {
  constructor(
    @Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository,
    private readonly users: ListUsers,
  ) {}

  async execute(
    actor: Actor,
  ): Promise<{ current: LegalVersion[]; accounts: AccountAcceptances[] }> {
    // ListUsers checks that the actor is the superadmin.
    const users = await this.users.execute(actor);
    const [current, acceptances] = await Promise.all([
      this.legal.current(),
      this.legal.latestAcceptances(),
    ]);
    const accounts = users
      .filter((user) => user.role !== 'SUPERADMIN')
      .map((user) => ({
        user,
        accepted: new Map(
          acceptances
            .filter((acceptance) => acceptance.userId === user.id)
            .map((acceptance) => [acceptance.document, acceptance] as const),
        ),
      }));
    return { current, accounts };
  }
}

/** The `TERMS_GATE` identity asks on every request: two small reads. */
@Injectable()
export class LegalTermsGate implements TermsGate {
  constructor(@Inject(LEGAL_REPOSITORY) private readonly legal: LegalRepository) {}

  async mustAccept(actor: Actor): Promise<boolean> {
    if (!mustAcceptTerms(actor)) return false;
    const current = await this.legal.current();
    if (current.length === 0) return false;
    const accepted = await this.legal.acceptedBy(actor.userId);
    return pendingVersions(actor, current, accepted).length > 0;
  }
}
