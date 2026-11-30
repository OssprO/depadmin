import type { Instant, StoredFile } from '../../../shared-kernel/index.js';
import type { ImageMediaType } from './upload.js';

/** Port: where the bytes live, one file per id. */
export interface FileDisk {
  write(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | null>;
  delete(name: string): Promise<void>;
  /** Every file there, by name, with when it was written. */
  list(): Promise<{ readonly name: string; readonly writtenAt: Instant }[]>;
}

export const FILE_DISK = Symbol('FileDisk');

/**
 * Port: re-encodes a photo, which drops its metadata (where it was taken) and anything
 * hidden in it, and shrinks it to `MAX_IMAGE_SIDE`. `FILE_UNREADABLE` if it is not one.
 */
export interface ImageCleaner {
  clean(bytes: Uint8Array, type: ImageMediaType): Promise<Uint8Array>;
}

export const IMAGE_CLEANER = Symbol('ImageCleaner');

/** Port: the files recorded in the database. */
export interface StoredFileRepository {
  add(file: StoredFile, at: Instant): Promise<void>;
  /** False when there was no such file, or it was removed already. */
  markRemoved(id: string, at: Instant): Promise<boolean>;
  findLive(id: string): Promise<StoredFile | null>;
  /** Those of these ids recorded and not removed, oldest first. */
  findLiveMany(ids: readonly string[]): Promise<StoredFile[]>;
  /** The bytes of every file still on disk (not purged), removed ones included. */
  totalSize(): Promise<number>;
  /** Which of these names are files recorded, removed or not. */
  recorded(names: readonly string[]): Promise<Set<string>>;
  /** Files removed before `before` that are still on disk. */
  removedBefore(before: Instant): Promise<string[]>;
  markPurged(ids: readonly string[], at: Instant): Promise<void>;
}

export const STORED_FILE_REPOSITORY = Symbol('StoredFileRepository');

/** How much may be kept in all. */
export interface FileSettings {
  readonly maxTotalBytes: number;
}

export const FILE_SETTINGS = Symbol('FileSettings');
