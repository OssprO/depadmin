import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { fakeJpeg, fakePdf } from '../../../../test/support/file-store.js';
import { FileService } from './file-service.js';
import { describePurge, PurgeFiles } from './purge-files.js';
import { InMemoryFileDisk, InMemoryStoredFileRepository, MarkingImageCleaner } from './testing.js';

function setup(maxTotalBytes = 1000) {
  const clock = FixedClock.on('2026-12-01');
  const disk = new InMemoryFileDisk(() => clock.now());
  const images = new MarkingImageCleaner();
  const files = new InMemoryStoredFileRepository();
  return {
    clock,
    disk,
    images,
    files,
    store: new FileService(disk, images, files, { maxTotalBytes }),
    purge: new PurgeFiles(disk, files, clock),
  };
}

describe('keeping a file (ADR-0036)', () => {
  it('re-encodes a photo, keeps a PDF as it came, and names it by a random id', async () => {
    const fx = setup();

    const photo = await fx.store.keep({ name: 'ticket.jpeg', bytes: fakeJpeg(64) });
    const pdf = await fx.store.keep({ name: 'factura.PDF', bytes: fakePdf(80) });

    expect(fx.images.cleaned).toEqual(['image/jpeg']);
    expect(photo).toMatchObject({ name: 'ticket.jpg', mediaType: 'image/jpeg', size: 65 });
    const kept = fx.disk.files.get(photo.id)!.bytes;
    expect(photo.sha256).toBe(createHash('sha256').update(kept).digest('hex'));
    expect(pdf).toMatchObject({ name: 'factura.pdf', mediaType: 'application/pdf', size: 80 });
    expect(fx.disk.files.get(pdf.id)!.bytes).toEqual(fakePdf(80));
    expect(photo.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('refuses what is not a photo or a PDF before touching the disk', async () => {
    const fx = setup();
    const html = new TextEncoder().encode('<html><script>alert(1)</script>');
    await expect(fx.store.keep({ name: 'foto.jpg', bytes: html })).rejects.toThrow(
      withCode('FILE_TYPE_UNSUPPORTED'),
    );
    expect(fx.disk.files.size).toBe(0);
  });

  it('refuses a file that would pass the total allowed', async () => {
    const fx = setup(150);
    await fx.store.record(
      await fx.store.keep({ name: 'a.pdf', bytes: fakePdf(100) }),
      fx.clock.now(),
    );
    await expect(fx.store.keep({ name: 'b.pdf', bytes: fakePdf(60) })).rejects.toThrow(
      withCode('FILE_STORAGE_FULL'),
    );
  });

  it('reads and describes only recorded files not removed', async () => {
    const fx = setup();
    const a = await fx.store.keep({ name: 'a.pdf', bytes: fakePdf() });
    const b = await fx.store.keep({ name: 'b.pdf', bytes: fakePdf() });
    expect(await fx.store.read(a.id)).toBeNull();

    await fx.store.record(a, fx.clock.now());
    await fx.store.record(b, fx.clock.now());
    expect((await fx.store.read(a.id))?.file).toEqual(a);
    expect(await fx.store.describe([a.id, b.id])).toEqual([a, b]);

    await fx.store.discard(a.id, fx.clock.now());
    expect(await fx.store.read(a.id)).toBeNull();
    expect(await fx.store.describe([a.id, b.id])).toEqual([b]);
  });
});

describe('purging the disk', () => {
  it('deletes a removed file after 30 days, and one never recorded after a day', async () => {
    const fx = setup();
    const removed = await fx.store.keep({ name: 'a.pdf', bytes: fakePdf() });
    const live = await fx.store.keep({ name: 'b.pdf', bytes: fakePdf() });
    const orphan = await fx.store.keep({ name: 'c.pdf', bytes: fakePdf() });
    await fx.store.record(removed, fx.clock.now());
    await fx.store.record(live, fx.clock.now());
    await fx.store.discard(removed.id, fx.clock.now());

    fx.clock.advanceSeconds(23 * 3600);
    expect(await fx.purge.execute()).toEqual({ removed: 0, unrecorded: 0 });

    fx.clock.advanceSeconds(2 * 3600);
    expect(await fx.purge.execute()).toEqual({ removed: 0, unrecorded: 1 });
    expect(fx.disk.files.has(orphan.id)).toBe(false);

    fx.clock.advanceDays(30);
    const purge = await fx.purge.execute();
    expect(purge).toEqual({ removed: 1, unrecorded: 0 });
    expect(describePurge(purge)).toBe('Deleted 1 removed files and 0 never recorded');
    expect([...fx.disk.files.keys()]).toEqual([live.id]);
    expect(fx.files.rows.get(removed.id)?.purgedAt).toEqual(fx.clock.now());
    // It no longer counts toward the total.
    expect(await fx.files.totalSize()).toBe(64);
    expect(describePurge(await fx.purge.execute())).toBeNull();
  });
});
