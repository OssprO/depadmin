import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Attachment as AttachmentResponse } from '@depadmin/shared';
import { z } from 'zod';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, type StoredFile, ValidationError } from '../../../shared-kernel/index.js';
import { AttachToMovement, ReadAttachment, RemoveAttachment } from '../application/index.js';

/** As multer hands over a file kept in memory. */
interface UploadedPart {
  readonly originalname: string;
  readonly buffer: Buffer;
}

/** What multer accepts before the file store checks it: one file, nothing else. */
const UPLOAD_LIMITS = { fileSize: 10 * 1024 * 1024, files: 1, fields: 0, parts: 1 };

const uuid = new ZodValidationPipe(z.uuid());

export const toAttachment = (file: StoredFile): AttachmentResponse => ({
  id: file.id,
  name: file.name,
  mediaType: file.mediaType,
  size: file.size,
});

/**
 * Busboy reads a part's file name as Latin-1, while browsers send it in UTF-8: «señal.jpg»
 * arrives as «seÃ±al.jpg». Read back as UTF-8 when it is valid UTF-8.
 */
function utf8Name(name: string): string {
  const bytes = Buffer.from(name, 'latin1');
  const decoded = bytes.toString('utf8');
  return Buffer.from(decoded, 'utf8').equals(bytes) ? decoded : name;
}

/**
 * The files of a row (ADR-0036). A download needs the session like any other route: the app
 * fetches it with its token and shows it, so the file is never at a public address.
 */
@Controller('movements/:id/attachments')
export class AttachmentsController {
  constructor(
    private readonly attach: AttachToMovement,
    private readonly removeAttachment: RemoveAttachment,
    private readonly read: ReadAttachment,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: UPLOAD_LIMITS }))
  async add(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
    @UploadedFile() part: UploadedPart | undefined,
  ): Promise<AttachmentResponse> {
    if (!part) throw new ValidationError('FILE_EMPTY', 'Send the file in the part «file»');
    const { file } = await this.attach.execute(actor, id, {
      name: utf8Name(part.originalname),
      bytes: new Uint8Array(part.buffer),
    });
    return toAttachment(file);
  }

  @Delete(':fileId')
  @HttpCode(204)
  async remove(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
    @Param('fileId', uuid) fileId: string,
  ): Promise<void> {
    await this.removeAttachment.execute(actor, id, fileId);
  }

  /**
   * Served as what it was kept as, never sniffed, in a sandbox (a PDF runs nothing), and
   * cached only by the browser that asked for it.
   */
  @Get(':fileId')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', 'sandbox')
  @Header('Cache-Control', 'private, max-age=3600')
  async download(
    @Param('id', uuid) id: string,
    @Param('fileId', uuid) fileId: string,
  ): Promise<StreamableFile> {
    const { file, bytes } = await this.read.execute(id, fileId);
    return new StreamableFile(bytes, {
      type: file.mediaType,
      length: file.size,
      disposition: `inline; filename="${asciiName(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    });
  }
}

/** The name for old clients: ASCII only. */
const asciiName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/["\\]/g, '') || 'archivo';
