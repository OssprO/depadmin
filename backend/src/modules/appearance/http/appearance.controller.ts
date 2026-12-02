import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  type CurrentPaletteResponse,
  type PaletteId,
  type PaletteSchedule as PaletteScheduleValue,
  type SchedulePaletteRequest,
  schedulePaletteRequestSchema,
} from '@depadmin/shared';
import { z } from 'zod';
import { CurrentActor, Public } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, LocalDate } from '../../../shared-kernel/index.js';
import {
  GetCurrentPalette,
  ListPaletteSchedules,
  type PaletteSchedule,
  RemovePaletteSchedule,
  SchedulePalette,
} from '../application/index.js';

// Stored ids are the catalog's: `SchedulePalette` refuses any other.
const toSchedule = (schedule: PaletteSchedule): PaletteScheduleValue => ({
  id: schedule.id,
  palette: schedule.palette as PaletteId,
  from: String(schedule.from),
  to: String(schedule.to),
});

/** Palettes of accents by date (phase 30b, ADR-0041). */
@Controller('appearance')
export class AppearanceController {
  constructor(
    private readonly current: GetCurrentPalette,
    private readonly list: ListPaletteSchedules,
    private readonly schedulePalette: SchedulePalette,
    private readonly removeSchedule: RemovePaletteSchedule,
  ) {}

  /** Today's palette, for every screen, the login's too. */
  @Public()
  @Get('palette')
  async palette(): Promise<CurrentPaletteResponse> {
    const schedule = await this.current.execute();
    return {
      palette: (schedule?.palette as PaletteId | undefined) ?? null,
      until: schedule ? String(schedule.to) : null,
    };
  }

  @Get('palettes')
  async schedules(): Promise<PaletteScheduleValue[]> {
    return (await this.list.execute()).map(toSchedule);
  }

  @Post('palettes')
  async schedule(
    @CurrentActor() actor: Actor,
    @Body(new ZodValidationPipe(schedulePaletteRequestSchema)) body: SchedulePaletteRequest,
  ): Promise<PaletteScheduleValue> {
    return toSchedule(
      await this.schedulePalette.execute(actor, {
        palette: body.palette,
        from: LocalDate.parse(body.from),
        to: LocalDate.parse(body.to),
      }),
    );
  }

  @Delete('palettes/:id')
  @HttpCode(204)
  async remove(
    @CurrentActor() actor: Actor,
    @Param('id', new ZodValidationPipe(z.uuid())) id: string,
  ): Promise<void> {
    await this.removeSchedule.execute(actor, id);
  }
}
