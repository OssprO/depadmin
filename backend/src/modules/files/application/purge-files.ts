import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../shared-kernel/index.js';
import {
  FILE_DISK,
  type FileDisk,
  STORED_FILE_REPOSITORY,
  type StoredFileRepository,
} from '../domain/index.js';

/**
 * A removed file stays on disk this long, so the database restored from a backup of these
 * days does not name a file that is gone (ADR-0036).
 */
export const REMOVED_FILES_KEPT_DAYS = 30;
/** A file kept but never recorded (its upload failed halfway) goes after a day. */
const UNRECORDED_KEPT_SECONDS = 24 * 60 * 60;

export interface Purge {
  readonly removed: number;
  readonly unrecorded: number;
}

/** What the job logs. */
export function describePurge({ removed, unrecorded }: Purge): string | null {
  if (removed + unrecorded === 0) return null;
  return `Deleted ${removed} removed files and ${unrecorded} never recorded`;
}

/**
 * Takes off the disk the files removed a month ago, and those kept for an upload whose unit
 * of work never recorded them. Nothing a row or a document names is touched.
 */
@Injectable()
export class PurgeFiles {
  constructor(
    @Inject(FILE_DISK) private readonly disk: FileDisk,
    @Inject(STORED_FILE_REPOSITORY) private readonly files: StoredFileRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<Purge> {
    const now = this.clock.now();
    const removed = await this.files.removedBefore(now.plusDays(-REMOVED_FILES_KEPT_DAYS));
    for (const id of removed) await this.disk.delete(id);
    await this.files.markPurged(removed, now);

    const old = (await this.disk.list()).filter(({ writtenAt }) =>
      writtenAt.isBefore(now.plusSeconds(-UNRECORDED_KEPT_SECONDS)),
    );
    const recorded = await this.files.recorded(old.map(({ name }) => name));
    const unrecorded = old.filter(({ name }) => !recorded.has(name));
    for (const { name } of unrecorded) await this.disk.delete(name);
    return { removed: removed.length, unrecorded: unrecorded.length };
  }
}
