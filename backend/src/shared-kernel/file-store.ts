import type { Instant } from './instant.js';

/** What the app keeps (ADR-0036): photos and PDFs, checked by their bytes. */
export const STORED_MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;
export type StoredMediaType = (typeof STORED_MEDIA_TYPES)[number];

/** A kept file, as the database knows it. Its bytes are on disk under its id. */
export interface StoredFile {
  readonly id: string;
  /** The name it was uploaded with, cleaned (no folders, no control characters). */
  readonly name: string;
  readonly mediaType: StoredMediaType;
  /** In bytes, as kept: a photo after it was re-encoded. */
  readonly size: number;
  /** SHA-256 of the bytes kept, in hex: what a restore is checked against. */
  readonly sha256: string;
}

/** A file as it arrives. */
export interface FileUpload {
  readonly name: string;
  readonly bytes: Uint8Array;
}

/**
 * Port: the files the app keeps, answered by the files module. Keeping a file is slow and
 * touches the disk, so it happens before the unit of work that records it, which may then
 * fail: a kept file never recorded leaves the disk the next day.
 */
export interface FileStore {
  /**
   * Checks an upload by its bytes (`FILE_TYPE_UNSUPPORTED`, `FILE_TOO_LARGE`, `FILE_EMPTY`,
   * `FILE_UNREADABLE`, `FILE_STORAGE_FULL`), re-encodes a photo, which drops its metadata,
   * and writes it to disk.
   */
  keep(upload: FileUpload): Promise<StoredFile>;
  /** Records a kept file, inside the unit of work of what it belongs to. */
  record(file: StoredFile, at: Instant): Promise<void>;
  /** Marks a recorded file removed; its bytes leave the disk days later. */
  discard(id: string, at: Instant): Promise<void>;
  /** The recorded files not removed among these, oldest first. */
  describe(ids: readonly string[]): Promise<StoredFile[]>;
  /** A recorded file not removed, with its bytes; null if there is none. */
  read(id: string): Promise<{ readonly file: StoredFile; readonly bytes: Uint8Array } | null>;
}

export const FILE_STORE = Symbol('FileStore');
