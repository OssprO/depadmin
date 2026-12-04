import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  type CreateDelegationRequest,
  createDelegationRequestSchema,
  type CurrentShiftResponse,
  type ShiftCalendarQuery,
  shiftCalendarQuerySchema,
  type ShiftDelegation,
  type ShiftMonth,
  type TemporaryDelegationRequest,
  temporaryDelegationRequestSchema,
  type TemporaryDelegationResponse,
} from '@depadmin/shared';
import { z } from 'zod';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, LocalDate, UnitNumber, YearMonth } from '../../../shared-kernel/index.js';
import {
  AnswerTemporaryDelegation,
  CancelDelegation,
  DelegateShift,
  GetShiftCalendar,
  GetTemporaryDelegation,
  RequestTemporaryDelegation,
} from '../application/index.js';
import {
  toCurrentShift,
  toDelegation,
  toShiftMonth,
  toTemporaryDelegationResponse,
} from './presenters.js';

const idParam = new ZodValidationPipe(z.uuid());
const STEPS = z.enum(['accept', 'reject', 'withdraw', 'end']);

@Controller('shifts')
export class ShiftsController {
  constructor(
    private readonly calendar: GetShiftCalendar,
    private readonly delegateShift: DelegateShift,
    private readonly cancelDelegation: CancelDelegation,
    private readonly getTemporary: GetTemporaryDelegation,
    private readonly requestTemporary: RequestTemporaryDelegation,
    private readonly answerTemporary: AnswerTemporaryDelegation,
  ) {}

  @Get('calendar')
  async list(
    @CurrentActor() actor: Actor,
    @Query(new ZodValidationPipe(shiftCalendarQuerySchema)) query: ShiftCalendarQuery,
  ): Promise<ShiftMonth[]> {
    const months = await this.calendar.execute(
      actor,
      YearMonth.parse(query.from),
      YearMonth.parse(query.to),
    );
    return months.map(toShiftMonth);
  }

  @Get('current')
  async current(@CurrentActor() actor: Actor): Promise<CurrentShiftResponse> {
    return toCurrentShift(await this.calendar.current(actor));
  }

  @Post('delegations')
  async delegate(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(createDelegationRequestSchema)) body: CreateDelegationRequest,
  ): Promise<ShiftDelegation> {
    const delegation = await this.delegateShift.execute(actor, {
      from: YearMonth.parse(body.from),
      to: YearMonth.parse(body.to),
      delegateUnit: UnitNumber.of(body.delegateUnit),
      reason: body.reason,
    });
    return toDelegation(delegation);
  }

  @Post('delegations/:id/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
  ): Promise<ShiftDelegation> {
    return toDelegation(await this.cancelDelegation.execute(actor, id));
  }

  /** The current period's temporary delegation and what the caller may do (ADR-0045). */
  @Get('temporary-delegation')
  async temporary(@CurrentActor() actor: Actor): Promise<TemporaryDelegationResponse> {
    return toTemporaryDelegationResponse(await this.getTemporary.execute(actor));
  }

  @Post('temporary-delegations')
  @HttpCode(204)
  async requestCover(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(temporaryDelegationRequestSchema)) body: TemporaryDelegationRequest,
  ): Promise<void> {
    await this.requestTemporary.execute(actor, {
      delegateUnit: UnitNumber.of(body.delegateUnit),
      startsOn: LocalDate.parse(body.startsOn),
      endsOn: body.endsOn === null ? null : LocalDate.parse(body.endsOn),
    });
  }

  /** Accept, reject, withdraw, or end before its last day. */
  @Post('temporary-delegations/:id/:step')
  @HttpCode(204)
  async step(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
    @Param('step', new ZodValidationPipe(STEPS)) step: z.infer<typeof STEPS>,
  ): Promise<void> {
    await this.answerTemporary[step](actor, id);
  }
}
