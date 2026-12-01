import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalFileDisk } from './local-file-disk.js';

const ID = '3f1e2a7c-5b10-4d9c-8b7a-0b9d8f5e7c2a';

describe('LocalFileDisk', () => {
  const dirs: string[] = [];
  const disk = () => {
    const dir = mkdtempSync(join(tmpdir(), 'depadmin-files-'));
    dirs.push(dir);
    // A folder inside, made on the first write.
    return { dir: join(dir, 'files'), disk: new LocalFileDisk(join(dir, 'files')) };
  };
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('writes a file whole under its id, readable by the backups', async () => {
    const { dir, disk: files } = disk();
    expect(await files.list()).toEqual([]);

    await files.write(ID, new Uint8Array([1, 2, 3]));

    expect(readdirSync(dir)).toEqual([ID]);
    expect(statSync(join(dir, ID)).mode & 0o777).toBe(0o644);
    expect(await files.read(ID)).toEqual(new Uint8Array([1, 2, 3]));
    const [listed] = await files.list();
    expect(listed?.name).toBe(ID);
  });

  it('answers null for a file that is not there, and deletes quietly', async () => {
    const { disk: files } = disk();
    expect(await files.read(ID)).toBeNull();
    await files.write(ID, new Uint8Array([1]));
    await files.delete(ID);
    await files.delete(ID);
    expect(await files.read(ID)).toBeNull();
  });

  it('never steps out of its folder', async () => {
    const { disk: files } = disk();
    await expect(files.read('../secret')).rejects.toThrow(/Not a file name/);
    await expect(files.delete('.hidden')).rejects.toThrow(/Not a file name/);
  });
});
