import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  ConflictError,
  type FileStore,
  type FileUpload,
  type Instant,
  type StoredFile,
} from '../../../shared-kernel/index.js';
import {
  checkUpload,
  cleanFileName,
  FILE_DISK,
  FILE_SETTINGS,
  type FileDisk,
  type FileSettings,
  IMAGE_CLEANER,
  type ImageCleaner,
  isImage,
  STORED_FILE_REPOSITORY,
  type StoredFileRepository,
} from '../domain/index.js';

/**
 * The `FILE_STORE` other modules use (ADR-0036): checks an upload by its bytes, re-encodes a
 * photo, keeps it on disk under a random id, and records it when the caller's unit of work
 * does. The name it came with, its type, size and SHA-256 go in the database.
 */
@Injectable()
export class FileService implements FileStore {
  constructor(
    @Inject(FILE_DISK) private readonly disk: FileDisk,
    @Inject(IMAGE_CLEANER) private readonly images: ImageCleaner,
    @Inject(STORED_FILE_REPOSITORY) private readonly files: StoredFileRepository,
    @Inject(FILE_SETTINGS) private readonly settings: FileSettings,
  ) {}

  async keep(upload: FileUpload): Promise<StoredFile> {
    const mediaType = checkUpload(upload.bytes);
    const bytes = isImage(mediaType)
      ? await this.images.clean(upload.bytes, mediaType)
      : upload.bytes;
    if ((await this.files.totalSize()) + bytes.length > this.settings.maxTotalBytes) {
      throw new ConflictError('FILE_STORAGE_FULL', 'The files would pass FILES_MAX_TOTAL_MB');
    }
    const file: StoredFile = {
      id: randomUUID(),
      name: cleanFileName(upload.name, mediaType),
      mediaType,
      size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
    await this.disk.write(file.id, bytes);
    return file;
  }

  record(file: StoredFile, at: Instant): Promise<void> {
    return this.files.add(file, at);
  }

  async discard(id: string, at: Instant): Promise<void> {
    await this.files.markRemoved(id, at);
  }

  describe(ids: readonly string[]): Promise<StoredFile[]> {
    return ids.length === 0 ? Promise.resolve([]) : this.files.findLiveMany(ids);
  }

  async read(id: string) {
    const file = await this.files.findLive(id);
    const bytes = file && (await this.disk.read(file.id));
    return file && bytes ? { file, bytes } : null;
  }
}
