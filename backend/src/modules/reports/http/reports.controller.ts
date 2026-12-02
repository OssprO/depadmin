import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  type ActivityCalendar as ActivityCalendarResponse,
  type ActivityCalendarQuery,
  activityCalendarQuerySchema,
  type AccountStatement,
  type AccountSummary,
  type MonthHistory,
  type MonthlyReport,
  type OpeningBalance as OpeningBalanceResponse,
  type OpeningBalanceRequest,
  openingBalanceRequestSchema,
  type OpeningBalances,
  type ReportingStart,
  type ReportingStartResponse,
  type ReportRangeQuery,
  reportRangeQuerySchema,
  type ShiftCalendarQuery,
  shiftCalendarQuerySchema,
  type Summary,
  type SummaryQuery,
  summaryQuerySchema,
  reportingStartSchema,
  type UnitNumberValue,
  unitNumberSchema,
  yearMonthSchema,
} from '@depadmin/shared';
import { z } from 'zod';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, Money, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import {
  CloseMonth,
  GetAccounts,
  GetActivityCalendar,
  GetMonthHistory,
  GetMonthlyReport,
  GetOpeningBalances,
  GetReportingStart,
  OpenMonth,
  RenderMonthlyReport,
  GetYearlySummary,
  RenderReportRange,
  RenderShiftSchedule,
  RenderYearlySummary,
  ReopenMonth,
  SetOpeningBalance,
  SetReportingStart,
} from '../application/index.js';
import {
  toAccountStatement,
  toAccountSummary,
  toActivityCalendar,
  toMonthHistory,
  toMonthlyReport,
  toOpeningBalance,
} from './presenters.js';

const monthParam = new ZodValidationPipe(yearMonthSchema.transform((m) => YearMonth.parse(m)));

/**
 * Laying out a year of reports keeps the API busy for a second or two (1.6 s on the admin's
 * laptop), so one address may ask for a handful a minute: plenty to download and share, too
 * few to keep it busy on purpose.
 */
const REPORT_RANGES_PER_MINUTE = 6;

@Controller()
export class ReportsController {
  constructor(
    private readonly getStart: GetReportingStart,
    private readonly setStart: SetReportingStart,
    private readonly openMonth: OpenMonth,
    private readonly closeMonth: CloseMonth,
    private readonly reopenMonth: ReopenMonth,
    private readonly monthlyReport: GetMonthlyReport,
    private readonly history: GetMonthHistory,
    private readonly pdf: RenderMonthlyReport,
    private readonly rangePdf: RenderReportRange,
    private readonly yearlySummary: GetYearlySummary,
    private readonly summaryPdf: RenderYearlySummary,
    private readonly getOpening: GetOpeningBalances,
    private readonly setOpening: SetOpeningBalance,
    private readonly accounts: GetAccounts,
    private readonly activityCalendar: GetActivityCalendar,
    private readonly schedulePdf: RenderShiftSchedule,
  ) {}

  @Get('reporting-start')
  async start(): Promise<ReportingStartResponse> {
    const start = await this.getStart.execute();
    return {
      start: start && {
        month: String(start.month),
        openingBalance: start.openingBalance.centavos,
        cutover: String(start.cutover),
      },
    };
  }

  @Put('reporting-start')
  @HttpCode(204)
  async setReportingStart(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(reportingStartSchema)) body: ReportingStart,
  ): Promise<void> {
    await this.setStart.execute(actor, {
      month: YearMonth.parse(body.month),
      openingBalance: Money.ofCentavos(body.openingBalance),
    });
  }

  /** Every opened month, newest first. */
  @Get('months')
  async months(@CurrentActor() actor: Actor): Promise<MonthHistory> {
    return toMonthHistory(await this.history.execute(actor));
  }

  @Get('months/:month')
  async month(
    @CurrentActor() actor: Actor,
    @Param('month', monthParam) month: YearMonth,
  ): Promise<MonthlyReport> {
    return toMonthlyReport(await this.monthlyReport.execute(actor, month));
  }

  @Post('months/:month/open')
  @HttpCode(200)
  async open(
    @CurrentActor() actor: Actor,
    @Param('month', monthParam) month: YearMonth,
  ): Promise<{ opened: string[] }> {
    const opened = await this.openMonth.execute(actor, month);
    return { opened: opened.map((report) => String(report.month)) };
  }

  /** The month's report as a PDF: frozen once closed, a draft while open. */
  @Get('months/:month/report.pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async report(@Param('month', monthParam) month: YearMonth): Promise<StreamableFile> {
    return new StreamableFile(await this.pdf.execute(month), {
      disposition: `attachment; filename="reporte-${String(month)}.pdf"`,
    });
  }

  /** Several months' reports in one PDF, one after the other, as the balances on paper. */
  @Get('report.pdf')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: REPORT_RANGES_PER_MINUTE, ttl: 60_000 } })
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async reportRange(
    @Query(new ZodValidationPipe(reportRangeQuerySchema)) query: ReportRangeQuery,
  ): Promise<StreamableFile> {
    const pdf = await this.rangePdf.execute(YearMonth.parse(query.from), YearMonth.parse(query.to));
    return new StreamableFile(pdf, {
      disposition: `attachment; filename="reporte-${query.from}-a-${query.to}.pdf"`,
    });
  }

  /** A year, or up to 24 months: figures, types, the biggest expenses, fees and arrears. */
  @Get('summary')
  async summary(
    @Query(new ZodValidationPipe(summaryQuerySchema)) query: SummaryQuery,
  ): Promise<Summary> {
    const summary = await this.yearlySummary.execute(
      YearMonth.parse(query.from),
      YearMonth.parse(query.to),
    );
    const centavos = (record: Readonly<Record<string, Money>>) =>
      Object.fromEntries(Object.entries(record).map(([key, value]) => [key, value.centavos]));
    return {
      from: String(summary.from),
      to: String(summary.to),
      months: summary.months.map((month) => ({
        month: String(month.month),
        status: month.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
        historical: month.historical,
        openingBalance: month.openingBalance.centavos,
        income: month.income.centavos,
        expense: month.expense.centavos,
        closingBalance: month.closingBalance.centavos,
        byCategory: centavos(month.byCategory) as Summary['byCategory'],
      })),
      openingBalance: summary.openingBalance.centavos,
      income: summary.income.centavos,
      expense: summary.expense.centavos,
      closingBalance: summary.closingBalance.centavos,
      byCategory: centavos(summary.byCategory) as Summary['byCategory'],
      biggestExpenses: summary.biggestExpenses.map((row) => ({
        date: String(row.date),
        description: row.description,
        amount: row.amount.centavos,
      })),
      cutover: String(summary.cutover),
      fees: summary.fees.map((fee) => ({
        month: String(fee.month),
        charged: fee.charged.centavos,
        onTime: fee.onTime.centavos,
        late: fee.late.centavos,
        owed: fee.owed.centavos,
      })),
      arrears: summary.arrears.map((row) => ({
        unit: row.unit.value as Summary['arrears'][number]['unit'],
        months: row.months.map((month) => ({
          month: String(month.month),
          monthsOwed: month.monthsOwed,
          owed: month.owed.centavos,
        })),
      })),
    };
  }

  /** The summary as a PDF; laying out two years takes a moment, so it is throttled. */
  @Get('summary.pdf')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: REPORT_RANGES_PER_MINUTE, ttl: 60_000 } })
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async summaryPdfFile(
    @Query(new ZodValidationPipe(summaryQuerySchema)) query: SummaryQuery,
  ): Promise<StreamableFile> {
    const pdf = await this.summaryPdf.execute(
      YearMonth.parse(query.from),
      YearMonth.parse(query.to),
    );
    return new StreamableFile(pdf, {
      disposition: `attachment; filename="resumen-${query.from}-a-${query.to}.pdf"`,
    });
  }

  /** A month as a grid of days, with what happens in the building on each (phase 29). */
  @Get('activity-calendar')
  async activity(
    @Query(new ZodValidationPipe(activityCalendarQuerySchema)) query: ActivityCalendarQuery,
  ): Promise<ActivityCalendarResponse> {
    return toActivityCalendar(await this.activityCalendar.execute(YearMonth.parse(query.month)));
  }

  /** The shift schedule of a range, to share: periods, delegations, penalties, deadlines. */
  @Get('shifts.pdf')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: REPORT_RANGES_PER_MINUTE, ttl: 60_000 } })
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async shiftSchedulePdf(
    @Query(new ZodValidationPipe(shiftCalendarQuerySchema)) query: ShiftCalendarQuery,
  ): Promise<StreamableFile> {
    const pdf = await this.schedulePdf.execute(
      YearMonth.parse(query.from),
      YearMonth.parse(query.to),
    );
    return new StreamableFile(pdf, {
      disposition: `attachment; filename="turnos-${query.from}-a-${query.to}.pdf"`,
    });
  }

  @Post('months/:month/close')
  @HttpCode(204)
  async close(
    @CurrentActor() actor: Actor,
    @Param('month', monthParam) month: YearMonth,
  ): Promise<void> {
    await this.closeMonth.execute(actor, month);
  }

  @Post('months/:month/reopen')
  @HttpCode(204)
  async reopen(
    @CurrentActor() actor: Actor,
    @Param('month', monthParam) month: YearMonth,
  ): Promise<void> {
    await this.reopenMonth.execute(actor, month);
  }

  /** The initial load: what each depto carried into the books. Everyone may read it. */
  @Get('opening-balances')
  async openingBalances(): Promise<OpeningBalances> {
    const { start, locked, balances } = await this.getOpening.execute();
    return { start: String(start), locked, balances: balances.map(toOpeningBalance) };
  }

  @Put('opening-balances/:unit')
  async setOpeningBalance(
    @CurrentActor() actor: Actor,
    @Param('unit', new ZodValidationPipe(z.coerce.number().pipe(unitNumberSchema)))
    unit: UnitNumberValue,
    @Body(new ZodValidationPipe(openingBalanceRequestSchema)) body: OpeningBalanceRequest,
  ): Promise<OpeningBalanceResponse> {
    const balance = await this.setOpening.execute(
      actor,
      UnitNumber.of(unit),
      body.debts.map((debt) => ({
        month: YearMonth.parse(debt.month),
        type: debt.type,
        amount: Money.ofCentavos(debt.amount),
      })),
      Money.ofCentavos(body.credit),
    );
    return toOpeningBalance(balance);
  }

  /** Everyone's adeudo and adelanto. */
  @Get('accounts')
  async list(): Promise<AccountSummary[]> {
    return (await this.accounts.all()).map(toAccountSummary);
  }

  @Get('accounts/:unit')
  async account(
    @Param('unit', new ZodValidationPipe(z.coerce.number().pipe(unitNumberSchema)))
    unit: UnitNumberValue,
  ): Promise<AccountStatement> {
    const [statement, payments] = await Promise.all([
      this.accounts.of(UnitNumber.of(unit)),
      this.accounts.paymentsOf(UnitNumber.of(unit)),
    ]);
    return toAccountStatement(statement, payments);
  }
}
