import type {
  Acceptance,
  AcceptedVersions,
  LegalDocument,
  LegalVersion,
} from './legal-document.js';

/** Port: the legal documents' versions, and who accepted which. Both only ever grow. */
export interface LegalRepository {
  /** The version in force of each document that has one. */
  current(): Promise<LegalVersion[]>;
  /** Oldest first. */
  versions(document: LegalDocument): Promise<LegalVersion[]>;
  version(document: LegalDocument, number: number): Promise<LegalVersion | null>;
  add(version: LegalVersion): Promise<void>;
  /** Publications happen one after the other until the current unit of work ends. */
  lock(): Promise<void>;
  acceptedBy(userId: string): Promise<AcceptedVersions>;
  accept(acceptances: readonly Acceptance[]): Promise<void>;
  /** The latest acceptance of each document by each account. */
  latestAcceptances(): Promise<Acceptance[]>;
}

export const LEGAL_REPOSITORY = Symbol('LegalRepository');
