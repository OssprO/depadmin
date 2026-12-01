import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../../../test/support/database.js';
import { LocalDate, Money, YearMonth } from '../../../shared-kernel/index.js';
import { CashMovement } from '../domain/index.js';
import { PrismaAttachmentRepository } from './prisma-attachment.repository.js';
import { PrismaCashMovementRepository } from './prisma-cash-movement.repository.js';

const ctx = useTestDatabase();
const links = () => new PrismaAttachmentRepository(ctx.database);

async function givenRow(date: string): Promise<string> {
  const movement = CashMovement.record(crypto.randomUUID(), {
    date: LocalDate.parse(date),
    category: 'OTHER_EXPENSE',
    amount: Money.ofPesos(85),
    description: 'Foco',
    unit: null,
    week: null,
  });
  await new PrismaCashMovementRepository(ctx.database).save([movement]);
  return movement.id;
}

/** The file's record, written straight: files is another module. */
async function givenFile(): Promise<string> {
  const id = crypto.randomUUID();
  await ctx.database.client.storedFile.create({
    data: {
      id,
      name: 'ticket.jpg',
      mediaType: 'image/jpeg',
      size: 10,
      sha256: '0'.repeat(64),
      storedAt: new Date(),
    },
  });
  return id;
}

describe('PrismaAttachmentRepository', () => {
  it("links files to rows, and finds a month's by the rows' dates", async () => {
    const october = await givenRow('2026-10-31');
    const november = await givenRow('2026-11-01');
    const [a, b, c] = [await givenFile(), await givenFile(), await givenFile()];
    await links().add({ movementId: october, fileId: a });
    await links().add({ movementId: october, fileId: b });
    await links().add({ movementId: november, fileId: c });

    expect((await links().of(october)).map(({ fileId }) => fileId).sort()).toEqual([a, b].sort());
    expect(await links().inMonth(YearMonth.parse('2026-11'))).toEqual([
      { movementId: november, fileId: c },
    ]);
    // A file backs one row only.
    await expect(links().add({ movementId: november, fileId: a })).rejects.toThrow();
  });
});
