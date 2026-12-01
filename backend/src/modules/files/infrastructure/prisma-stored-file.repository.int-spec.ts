import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../../../test/support/database.js';
import { Instant, type StoredFile } from '../../../shared-kernel/index.js';
import { PrismaStoredFileRepository } from './prisma-stored-file.repository.js';

const ctx = useTestDatabase();
const files = () => new PrismaStoredFileRepository(ctx.database);
const now = Instant.ofEpochMillis(Date.parse('2026-12-01T18:00:00.000Z'));

const file = (name: string, size = 100): StoredFile => ({
  id: crypto.randomUUID(),
  name,
  mediaType: name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
  size,
  sha256: 'ab'.repeat(32),
});

describe('PrismaStoredFileRepository', () => {
  it('records files, describes the live ones oldest first, and removes them once', async () => {
    const ticket = file('ticket.jpg');
    const invoice = file('factura.pdf', 300);
    await files().add(invoice, now.plusSeconds(60));
    await files().add(ticket, now);

    expect(await files().findLive(ticket.id)).toEqual(ticket);
    expect(await files().findLiveMany([invoice.id, ticket.id, 'nonsense'])).toEqual([
      ticket,
      invoice,
    ]);
    expect(await files().totalSize()).toBe(400);

    expect(await files().markRemoved(ticket.id, now)).toBe(true);
    expect(await files().markRemoved(ticket.id, now)).toBe(false);
    expect(await files().findLive(ticket.id)).toBeNull();
    expect(await files().findLive('not-an-id')).toBeNull();
    // Still on disk until purged: it still counts.
    expect(await files().totalSize()).toBe(400);
  });

  it('finds what to purge, and what on disk was never recorded', async () => {
    const old = file('viejo.pdf');
    const recent = file('reciente.pdf');
    await files().add(old, now);
    await files().add(recent, now);
    await files().markRemoved(old.id, now);
    await files().markRemoved(recent.id, now.plusDays(20));

    const purgeable = await files().removedBefore(now.plusDays(1));
    expect(purgeable).toEqual([old.id]);
    await files().markPurged(purgeable, now.plusDays(31));
    expect(await files().removedBefore(now.plusDays(60))).toEqual([recent.id]);
    expect(await files().totalSize()).toBe(100);

    const stray = crypto.randomUUID();
    expect(await files().recorded([old.id, stray, `${stray}.part`])).toEqual(new Set([old.id]));
  });

  it('stores only what a kept file can be', async () => {
    const write = (data: object) =>
      ctx.database.client.storedFile.create({
        data: { ...file('a.jpg'), storedAt: new Date(), ...data },
      });
    await expect(write({ mediaType: 'image/svg+xml' })).rejects.toThrow(/stored_file_media_type/);
    await expect(write({ size: 11 * 1024 * 1024 })).rejects.toThrow(/stored_file_size/);
    await expect(write({ sha256: 'X'.repeat(64) })).rejects.toThrow(/stored_file_sha256/);
    await expect(write({ name: '.jpg' })).rejects.toThrow(/stored_file_name/);
    await expect(write({ purgedAt: new Date() })).rejects.toThrow(/stored_file_purged/);
  });
});
