// In-memory wiring for the legal use case specs. Excluded from the build.
import type {
  Acceptance,
  AcceptedVersions,
  LegalDocument,
  LegalRepository,
  LegalVersion,
} from '../domain/index.js';
import { LEGAL_DOCUMENTS } from '../domain/index.js';

export class InMemoryLegalRepository implements LegalRepository {
  readonly published: LegalVersion[] = [];
  readonly acceptances: Acceptance[] = [];
  locks = 0;

  current(): Promise<LegalVersion[]> {
    return Promise.resolve(
      LEGAL_DOCUMENTS.flatMap((document) => {
        const last = this.of(document).at(-1);
        return last ? [last] : [];
      }),
    );
  }

  versions(document: LegalDocument): Promise<LegalVersion[]> {
    return Promise.resolve(this.of(document));
  }

  version(document: LegalDocument, number: number): Promise<LegalVersion | null> {
    return Promise.resolve(this.of(document).find((v) => v.number === number) ?? null);
  }

  add(version: LegalVersion): Promise<void> {
    this.published.push(version);
    return Promise.resolve();
  }

  lock(): Promise<void> {
    this.locks += 1;
    return Promise.resolve();
  }

  acceptedBy(userId: string): Promise<AcceptedVersions> {
    const latest = new Map<LegalDocument, number>();
    for (const row of this.acceptances.filter((a) => a.userId === userId)) {
      latest.set(row.document, Math.max(latest.get(row.document) ?? 0, row.version));
    }
    return Promise.resolve(latest);
  }

  accept(acceptances: readonly Acceptance[]): Promise<void> {
    this.acceptances.push(...acceptances);
    return Promise.resolve();
  }

  latestAcceptances(): Promise<Acceptance[]> {
    const latest = new Map<string, Acceptance>();
    for (const row of this.acceptances) {
      const key = `${row.userId}:${row.document}`;
      const seen = latest.get(key);
      if (!seen || seen.version < row.version) latest.set(key, row);
    }
    return Promise.resolve([...latest.values()]);
  }

  private of(document: LegalDocument): LegalVersion[] {
    return this.published
      .filter((version) => version.document === document)
      .sort((a, b) => a.number - b.number);
  }
}
