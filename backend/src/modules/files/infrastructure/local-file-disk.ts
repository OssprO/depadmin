import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Instant } from '../../../shared-kernel/index.js';
import type { FileDisk } from '../domain/index.js';

/** A name of this folder: no separators, nothing hidden or relative. */
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9.-]*$/;

/**
 * The files in a folder of the API's (`FILES_DIR`): a Docker volume of their own in
 * production, which only the API writes and the backups read. Each is written whole under
 * a temporary name and then renamed, so a half-written file never has an id's name. They
 * are readable by others (0644): the backup runs as another user, and the folder is only
 * reachable through the volume.
 */
export class LocalFileDisk implements FileDisk {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = resolve(dir);
  }

  async write(id: string, bytes: Uint8Array): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o755 });
    const temporary = this.path(`${id}.part`);
    await writeFile(temporary, bytes, { mode: 0o644, flag: 'wx' });
    await rename(temporary, this.path(id));
  }

  async read(id: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.path(id)));
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async delete(name: string): Promise<void> {
    await rm(this.path(name), { force: true });
  }

  async list() {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    const files = [];
    for (const name of names.filter((candidate) => SAFE_NAME.test(candidate))) {
      const stats = await stat(this.path(name));
      if (stats.isFile())
        files.push({ name, writtenAt: Instant.ofEpochMillis(Math.floor(stats.mtimeMs)) });
    }
    return files;
  }

  private path(name: string): string {
    if (!SAFE_NAME.test(name)) throw new Error(`Not a file name of the store: ${name}`);
    return join(this.dir, name);
  }
}

const isMissing = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';
