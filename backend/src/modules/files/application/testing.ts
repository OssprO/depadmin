// In-memory adapters for the files use case specs. Excluded from the build.
import type { Instant, StoredFile } from '../../../shared-kernel/index.js';
import type {
  FileDisk,
  ImageCleaner,
  ImageMediaType,
  StoredFileRepository,
} from '../domain/index.js';

export class InMemoryFileDisk implements FileDisk {
  readonly files = new Map<string, { bytes: Uint8Array; writtenAt: Instant }>();

  constructor(private readonly now: () => Instant) {}

  write(id: string, bytes: Uint8Array): Promise<void> {
    this.files.set(id, { bytes, writtenAt: this.now() });
    return Promise.resolve();
  }

  read(id: string): Promise<Uint8Array | null> {
    return Promise.resolve(this.files.get(id)?.bytes ?? null);
  }

  delete(name: string): Promise<void> {
    this.files.delete(name);
    return Promise.resolve();
  }

  list() {
    return Promise.resolve([...this.files].map(([name, { writtenAt }]) => ({ name, writtenAt })));
  }
}

/** Marks what it "re-encoded" by appending a byte, so a spec sees it ran. */
export class MarkingImageCleaner implements ImageCleaner {
  readonly cleaned: ImageMediaType[] = [];

  clean(bytes: Uint8Array, type: ImageMediaType): Promise<Uint8Array> {
    this.cleaned.push(type);
    return Promise.resolve(new Uint8Array([...bytes, 0]));
  }
}

interface Row {
  file: StoredFile;
  removedAt: Instant | null;
  purgedAt: Instant | null;
}

export class InMemoryStoredFileRepository implements StoredFileRepository {
  readonly rows = new Map<string, Row>();

  add(file: StoredFile): Promise<void> {
    this.rows.set(file.id, { file, removedAt: null, purgedAt: null });
    return Promise.resolve();
  }

  markRemoved(id: string, at: Instant): Promise<boolean> {
    const row = this.rows.get(id);
    if (!row || row.removedAt) return Promise.resolve(false);
    row.removedAt = at;
    return Promise.resolve(true);
  }

  findLive(id: string): Promise<StoredFile | null> {
    const row = this.rows.get(id);
    return Promise.resolve(row && !row.removedAt ? row.file : null);
  }

  findLiveMany(ids: readonly string[]): Promise<StoredFile[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => ids.includes(row.file.id) && !row.removedAt)
        .map((row) => row.file),
    );
  }

  totalSize(): Promise<number> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => !row.purgedAt)
        .reduce((total, row) => total + row.file.size, 0),
    );
  }

  recorded(names: readonly string[]): Promise<Set<string>> {
    return Promise.resolve(new Set(names.filter((name) => this.rows.has(name))));
  }

  removedBefore(before: Instant): Promise<string[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => row.removedAt?.isBefore(before) && !row.purgedAt)
        .map((row) => row.file.id),
    );
  }

  markPurged(ids: readonly string[], at: Instant): Promise<void> {
    for (const id of ids) this.rows.get(id)!.purgedAt = at;
    return Promise.resolve();
  }
}
