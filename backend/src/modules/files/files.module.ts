import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../platform/config/env.js';
import { FILE_STORE } from '../../shared-kernel/index.js';
import { FileService, PurgeFiles } from './application/index.js';
import {
  FILE_DISK,
  FILE_SETTINGS,
  type FileSettings,
  IMAGE_CLEANER,
  STORED_FILE_REPOSITORY,
} from './domain/index.js';
import { LocalFileDisk } from './infrastructure/local-file-disk.js';
import { PrismaStoredFileRepository } from './infrastructure/prisma-stored-file.repository.js';
import { SharpImageCleaner } from './infrastructure/sharp-image-cleaner.js';
import { PurgeFilesJob } from './jobs/purge-files.job.js';

const MB = 1024 * 1024;

/**
 * Global, like the outbox: any module's use cases inject `FILE_STORE` (a shared-kernel port)
 * to keep files (ADR-0036) without importing this module.
 */
@Global()
@Module({
  providers: [
    {
      provide: FILE_DISK,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new LocalFileDisk(config.get('FILES_DIR', { infer: true })),
    },
    {
      provide: FILE_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): FileSettings => ({
        maxTotalBytes: config.get('FILES_MAX_TOTAL_MB', { infer: true }) * MB,
      }),
    },
    { provide: IMAGE_CLEANER, useClass: SharpImageCleaner },
    { provide: STORED_FILE_REPOSITORY, useClass: PrismaStoredFileRepository },
    FileService,
    { provide: FILE_STORE, useExisting: FileService },
    PurgeFiles,
    PurgeFilesJob,
  ],
  exports: [FILE_STORE],
})
export class FilesModule {}
