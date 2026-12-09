import { createHash, randomUUID } from 'node:crypto';
import { checkUpload, cleanFileName } from '../../src/modules/files/domain/index.js';
import type { FileStore, FileUpload, Instant, StoredFile } from '../../src/shared-kernel/index.js';
import type { FakeUnitOfWork } from './audit-trail.js';

/**
 * The file store for use case specs: it checks an upload by its bytes like the real one,
 * keeps it as it came (no re-encoding), and records it only if the unit of work commits.
 */
export class FakeFileStore implements FileStore {
  /** Kept on "disk", by id, recorded or not. */
  readonly kept = new Map<string, { file: StoredFile; bytes: Uint8Array }>();
  /** Recorded, in order, and whether removed. */
  readonly recorded = new Map<string, { removedAt: Instant | null }>();

  constructor(private readonly unitOfWork: FakeUnitOfWork) {}

  keep(upload: FileUpload): Promise<StoredFile> {
    const mediaType = checkUpload(upload.bytes);
    const file: StoredFile = {
      id: randomUUID(),
      name: cleanFileName(upload.name, mediaType),
      mediaType,
      size: upload.bytes.length,
      sha256: createHash('sha256').update(upload.bytes).digest('hex'),
    };
    this.kept.set(file.id, { file, bytes: upload.bytes });
    return Promise.resolve(file);
  }

  record(file: StoredFile): Promise<void> {
    this.unitOfWork.onCommit(() => this.recorded.set(file.id, { removedAt: null }));
    return Promise.resolve();
  }

  discard(id: string, at: Instant): Promise<void> {
    this.unitOfWork.onCommit(() => {
      const entry = this.recorded.get(id);
      if (entry && !entry.removedAt) entry.removedAt = at;
    });
    return Promise.resolve();
  }

  describe(ids: readonly string[]): Promise<StoredFile[]> {
    return Promise.resolve(
      [...this.recorded]
        .filter(([id, { removedAt }]) => ids.includes(id) && !removedAt)
        .map(([id]) => this.kept.get(id)!.file),
    );
  }

  read(id: string) {
    const live = this.recorded.get(id) && !this.recorded.get(id)!.removedAt;
    return Promise.resolve(live ? this.kept.get(id)! : null);
  }
}

/** The first bytes of each kind, enough for the checks; the rest is filler. */
export const fakeJpeg = (size = 64) => withSignature([0xff, 0xd8, 0xff, 0xe0], size);
export const fakePdf = (size = 64) =>
  withSignature(
    Array.from('%PDF-1.7', (c) => c.charCodeAt(0)),
    size,
  );

function withSignature(signature: readonly number[], size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set(signature);
  return bytes;
}
