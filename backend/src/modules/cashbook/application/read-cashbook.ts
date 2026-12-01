import { Inject, Injectable } from '@nestjs/common';
import {
  FILE_STORE,
  type FileStore,
  LocalDate,
  MONTH_LEDGER,
  type MonthLedger,
  type StoredFile,
  type UnitNumber,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import {
  ATTACHMENT_REPOSITORY,
  type AttachmentRepository,
  CASH_MOVEMENT_REPOSITORY,
  type CashbookTotals,
  type CashMovement,
  type CashMovementRepository,
  cleaningPayoutsOf,
  cleaningSpanOf,
  type GarbageWeek,
  garbageSchedule,
  garbageWeeksOf,
  MonthlyCashbook,
  type WeeklyCleaningPayout,
} from '../domain/index.js';

/** Read access to the cashbook for the reports module (lists, totals, payments, weeks). */
@Injectable()
export class ReadCashbook {
  constructor(
    @Inject(CASH_MOVEMENT_REPOSITORY) private readonly movements: CashMovementRepository,
    @Inject(MONTH_LEDGER) private readonly ledger: MonthLedger,
    @Inject(ATTACHMENT_REPOSITORY) private readonly attachments: AttachmentRepository,
    @Inject(FILE_STORE) private readonly files: FileStore,
  ) {}

  /** The files of each row of the month, by row id, oldest first (ADR-0036). */
  async attachmentsOf(month: YearMonth): Promise<Map<string, StoredFile[]>> {
    const links = await this.attachments.inMonth(month);
    const rowOf = new Map(links.map(({ movementId, fileId }) => [fileId, movementId]));
    const byRow = new Map<string, StoredFile[]>();
    for (const file of await this.files.describe([...rowOf.keys()])) {
      const row = rowOf.get(file.id)!;
      byRow.set(row, [...(byRow.get(row) ?? []), file]);
    }
    return byRow;
  }

  /** A month's live rows and totals. */
  async month(month: YearMonth): Promise<MonthlyCashbook> {
    const [status, rows] = await Promise.all([
      this.ledger.statusOf(month),
      this.movements.findByMonth(month),
    ]);
    return MonthlyCashbook.of(month, status === 'OPEN', rows);
  }

  /**
   * The totals of several months at once, by month: one read however many months there are
   * (the history keeps dozens open while it is checked against its paper).
   */
  async totalsOf(months: readonly YearMonth[]): Promise<Map<string, CashbookTotals>> {
    const sorted = [...months].sort((a, b) => a.compareTo(b));
    const first = sorted[0];
    const last = sorted.at(-1);
    if (!first || !last) return new Map();
    const rows = await this.movements.findBetween(LocalDate.firstOf(first), LocalDate.lastOf(last));
    return new Map(
      sorted.map((month) => {
        const book = MonthlyCashbook.of(
          month,
          false,
          rows.filter((row) => row.month.equals(month)),
        );
        return [String(month), book.totals()];
      }),
    );
  }

  /** The month's garbage weeks: paid, pending (a suggestion) or upcoming. */
  async garbageWeeks(month: YearMonth, today: LocalDate): Promise<GarbageWeek[]> {
    const weeks = garbageWeeksOf(month);
    const rows = await this.movements.findGarbageForWeeks(weeks[0]!, weeks.at(-1)!);
    return garbageSchedule(month, today, rows);
  }

  /** What to pay the cleaning person for each week that touches the month. */
  async cleaningPayouts(month: YearMonth): Promise<WeeklyCleaningPayout[]> {
    const { first, last } = cleaningSpanOf(month);
    return cleaningPayoutsOf(month, await this.movements.findBetween(first, last));
  }

  /** Live payments of one depto, or of all of them. */
  payments(unit?: UnitNumber): Promise<CashMovement[]> {
    return unit ? this.movements.findPaymentsOf(unit) : this.movements.findAllPayments();
  }

  /** One row, removed or not; null if there is none. */
  movement(id: string): Promise<CashMovement | null> {
    return this.movements.findById(id);
  }

  /** The rows of every month from `from` to `to`, oldest first, without the removed ones. */
  async between(from: YearMonth, to: YearMonth): Promise<CashMovement[]> {
    const rows = await this.movements.findBetween(LocalDate.firstOf(from), LocalDate.lastOf(to));
    return rows.filter((row) => !row.isRemoved).sort((a, b) => a.date.compareTo(b.date));
  }
}
