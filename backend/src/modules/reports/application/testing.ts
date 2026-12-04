// The whole bookkeeping flow wired to in-memory adapters, for the reports use case specs.
// Excluded from the build.
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { FakeFileStore } from '../../../../test/support/file-store.js';
import { FakePaperRecord } from '../../../../test/support/paper-record.js';
import { Instant, type YearMonthRange } from '../../../shared-kernel/index.js';
import {
  ChargeMaintenanceFees,
  GetAccountStatements,
  GetShiftSkipPenalties,
  ListOpeningBalances,
  ReplaceOpeningBalance,
} from '../../billing/application/index.js';
import {
  InMemoryChargeRepository,
  InMemoryOpeningCreditRepository,
} from '../../billing/application/testing.js';
import {
  AddMovement,
  CashbookAccess,
  ImportMovements,
  ReadCashbook,
  RemoveMovement,
  ReviseMovement,
} from '../../cashbook/application/index.js';
import { ListAuditLog } from '../../audit/application/index.js';
import {
  InMemoryAttachmentRepository,
  InMemoryCashMovementRepository,
} from '../../cashbook/application/testing.js';
import { GetRates, RecordEarlierRates } from '../../settings/application/index.js';
import { initialRateSettings } from '../../settings/application/testing.js';
import {
  GetShiftSchedule,
  LoadShiftCalendar,
  type ShiftSchedule,
} from '../../shifts/application/index.js';
import {
  InMemoryShiftDelegationRepository,
  InMemoryTemporaryDelegationRepository,
} from '../../shifts/application/testing.js';
import { ListUnits } from '../../units/application/index.js';
import { buildingWith } from '../../units/application/testing.js';
import {
  MonthlyReport,
  type ReceiptIssue,
  type ReceiptIssueRepository,
  type ReportingStart,
  ReportLedger,
  type ReportRepository,
} from '../domain/index.js';
import { ConflictError } from '../../../shared-kernel/index.js';
import { GetAccounts } from './accounts.js';
import { GetActivityCalendar } from './activity-calendar.js';
import { CloseMonth } from './close-month.js';
import { GetMonthlyReport } from './get-monthly-report.js';
import { IssueReceipt, VerifyReceipt } from './issue-receipt.js';
import { GetMonthHistory } from './month-history.js';
import type { PdfSigner } from './pdf-signer.js';
import { MonthOpening, OpenCurrentMonth, OpenMonth } from './open-month.js';
import { GetOpeningBalances, SetOpeningBalance } from './opening-balances.js';
import { ReopenMonth } from './reopen-month.js';
import {
  RenderAccountDocuments,
  type ReceiptDocument,
  type StatementDocument,
} from './receipts.js';
import {
  RenderMonthlyReport,
  type ReportDocument,
  type ReportRenderer,
} from './report-document.js';
import { ReportMonthLedger } from './report-month-ledger.js';
import { RenderReportRange } from './report-range.js';
import { GetYearlySummary, type YearlySummary } from './yearly-summary.js';
import { GetReportingStart, SetReportingStart, StartBooksWithHistory } from './reporting-start.js';
import { RenderShiftSchedule } from './shift-schedule.js';

export class InMemoryReportRepository implements ReportRepository {
  private start: ReportingStart | null = null;
  private readonly reports = new Map<string, MonthlyReport>();

  loadLedger(): Promise<ReportLedger | null> {
    if (!this.start) return Promise.resolve(null);
    const copies = [...this.reports.values()].map((r) =>
      MonthlyReport.restore(r.month, r.snapshot),
    );
    return Promise.resolve(ReportLedger.restore(this.start, copies));
  }

  saveStart(start: ReportingStart): Promise<void> {
    this.start = start;
    return Promise.resolve();
  }

  /** Locks only matter between concurrent transactions, which the specs do not run. */
  lockMonth(): Promise<void> {
    return Promise.resolve();
  }

  save(reports: readonly MonthlyReport[]): Promise<void> {
    for (const report of reports) {
      this.reports.set(String(report.month), MonthlyReport.restore(report.month, report.snapshot));
    }
    return Promise.resolve();
  }
}

export class InMemoryReceiptIssueRepository implements ReceiptIssueRepository {
  readonly issues: ReceiptIssue[] = [];

  ofMovements(movementIds: readonly string[]): Promise<ReceiptIssue[]> {
    return Promise.resolve(this.issues.filter((i) => movementIds.includes(i.movementId)));
  }

  ofFolio(folio: number): Promise<ReceiptIssue[]> {
    return Promise.resolve(this.issues.filter((i) => i.folio === folio));
  }

  add(issue: ReceiptIssue): Promise<void> {
    const same = (i: ReceiptIssue) =>
      i.movementId === issue.movementId && i.fingerprint === issue.fingerprint;
    if (this.issues.some(same)) {
      return Promise.reject(new ConflictError('RECEIPT_ALREADY_ISSUED', 'Already issued'));
    }
    this.issues.push(issue);
    return Promise.resolve();
  }
}

/** Marks what it signs, so a spec sees the receipt went through it. */
export class RecordingPdfSigner implements PdfSigner {
  readonly reasons: string[] = [];

  sign(pdf: Uint8Array, reason: string): Promise<Uint8Array> {
    this.reasons.push(reason);
    return Promise.resolve(new Uint8Array([...pdf, ...new TextEncoder().encode(' signed')]));
  }
}

/** Keeps the documents it is asked to render; the bytes are just the month. */
export class RecordingReportRenderer implements ReportRenderer {
  readonly documents: ReportDocument[] = [];
  readonly receipts: ReceiptDocument[] = [];
  readonly statements: StatementDocument[] = [];

  render(documents: readonly ReportDocument[]): Promise<Uint8Array> {
    this.documents.push(...documents);
    return Promise.resolve(new TextEncoder().encode(String(documents[0]?.month)));
  }

  renderReceipt(document: ReceiptDocument): Promise<Uint8Array> {
    this.receipts.push(document);
    return Promise.resolve(new TextEncoder().encode(`receipt ${document.folio}`));
  }

  renderStatement(document: StatementDocument): Promise<Uint8Array> {
    this.statements.push(document);
    return Promise.resolve(new TextEncoder().encode(`statement ${document.unit.value}`));
  }

  readonly summaries: YearlySummary[] = [];

  renderSummary(summary: YearlySummary): Promise<Uint8Array> {
    this.summaries.push(summary);
    return Promise.resolve(new TextEncoder().encode(`summary ${summary.from}`));
  }

  readonly schedules: ShiftSchedule[] = [];

  renderShiftSchedule(schedule: ShiftSchedule): Promise<Uint8Array> {
    this.schedules.push(schedule);
    return Promise.resolve(new TextEncoder().encode(`shifts ${schedule.from}`));
  }
}

/** Every use case of the books, on the given day, over in-memory storage. */
export function booksFixture(
  today: string,
  inactive: Record<number, YearMonthRange> = {},
  owners: Record<number, string> = {},
) {
  const clock = FixedClock.on(today);
  const unitOfWork = new FakeUnitOfWork();
  const audit = new RecordingAuditTrail(unitOfWork);
  const reports = new InMemoryReportRepository();
  const ledger = new ReportMonthLedger(reports);
  const movements = new InMemoryCashMovementRepository();
  const charges = new InMemoryChargeRepository();
  const credits = new InMemoryOpeningCreditRepository();
  const unitRepository = buildingWith(inactive, owners);
  const units = new ListUnits(unitRepository);
  const rateSettings = initialRateSettings();
  const rates = new GetRates(rateSettings);
  const delegations = new InMemoryShiftDelegationRepository();
  const temporaryDelegations = new InMemoryTemporaryDelegationRepository();
  const calendars = new LoadShiftCalendar(delegations, units, temporaryDelegations);
  const files = new FakeFileStore(unitOfWork);
  const attachments = new InMemoryAttachmentRepository(movements);
  const cashbook = new ReadCashbook(movements, ledger, attachments, files);
  const accounts = new GetAccounts(new GetAccountStatements(charges, credits), cashbook, reports);
  const openingBalances = new ListOpeningBalances(charges, credits);
  const opening = new MonthOpening(
    reports,
    unitOfWork,
    audit,
    new ChargeMaintenanceFees(charges, unitOfWork, audit, rates, units),
  );
  const renderer = new RecordingReportRenderer();
  const receiptIssues = new InMemoryReceiptIssueRepository();
  const signer = new RecordingPdfSigner();
  const paper = new FakePaperRecord();
  const access = new CashbookAccess(movements, ledger, clock, calendars);
  const pdf = new RenderMonthlyReport(
    reports,
    renderer,
    clock,
    cashbook,
    accounts,
    calendars,
    rates,
    paper,
  );
  return {
    clock,
    unitOfWork,
    audit,
    reports,
    ledger,
    cashbook,
    calendars,
    rates,
    unitRepository,
    rateSettings,
    access,
    renderer,
    charges,
    accounts,
    paper,
    movements,
    delegations,
    temporaryDelegations,
    files,
    attachments,
    receiptIssues,
    signer,
    issueReceipt: new IssueReceipt(receiptIssues, unitOfWork, audit, clock, cashbook, calendars),
    verifyReceipt: new VerifyReceipt(receiptIssues, cashbook),
    setStart: new SetReportingStart(reports, unitOfWork, audit, openingBalances),
    startWithHistory: new StartBooksWithHistory(reports, unitOfWork, clock),
    earlierRates: new RecordEarlierRates(rateSettings, unitOfWork),
    importRows: new ImportMovements(movements, unitOfWork, access),
    getOpening: new GetOpeningBalances(reports, openingBalances),
    setOpening: new SetOpeningBalance(
      reports,
      new ReplaceOpeningBalance(charges, credits, unitOfWork, audit),
    ),
    getStart: new GetReportingStart(reports),
    open: new OpenMonth(clock, calendars, opening),
    openCurrent: new OpenCurrentMonth(reports, clock, opening),
    close: new CloseMonth(reports, unitOfWork, audit, clock, calendars, cashbook),
    reopen: new ReopenMonth(reports, unitOfWork, audit),
    history: new GetMonthHistory(reports, clock, cashbook, calendars),
    pdf,
    range: new RenderReportRange(pdf, renderer),
    summary: new GetYearlySummary(reports, cashbook, accounts, clock),
    activity: new GetActivityCalendar(reports, calendars, cashbook, clock),
    schedulePdf: new RenderShiftSchedule(
      new GetShiftSchedule(calendars, new GetShiftSkipPenalties(charges), clock),
      renderer,
    ),
    add: new AddMovement(movements, unitOfWork, audit, access),
    revise: new ReviseMovement(movements, unitOfWork, audit, access),
    remove: new RemoveMovement(movements, unitOfWork, audit, access),
    view: new GetMonthlyReport(reports, clock, cashbook, accounts, calendars, rates, receiptIssues),
    accountDocuments: new RenderAccountDocuments(
      reports,
      renderer,
      clock,
      cashbook,
      accounts,
      new ListAuditLog(recordedLog(audit)),
      units,
      receiptIssues,
      signer,
    ),
  };
}

type AuditLogReader = ConstructorParameters<typeof ListAuditLog>[0];

/**
 * The log as `ListAuditLog` reads it, from what the specs' audit trail recorded (newest
 * first, filtered by entity and id). Enough for a receipt to find who added its payment.
 */
function recordedLog(audit: RecordingAuditTrail): AuditLogReader {
  return {
    page: ({ entity, entityId }) => {
      const entries = audit.entries
        .map(({ actor, change }, index) => ({
          id: String(index + 1),
          occurredAt: Instant.ofEpochMillis(index),
          actor:
            actor.role === 'OWNER'
              ? { role: 'OWNER' as const, unit: actor.unit }
              : actor.role === 'READER'
                ? { role: 'READER' as const, unit: actor.unit }
                : { role: actor.role },
          ...change,
        }))
        .filter((e) => (!entity || e.entity === entity) && (!entityId || e.entityId === entityId))
        .reverse();
      return Promise.resolve({ entries, nextCursor: null });
    },
  };
}
