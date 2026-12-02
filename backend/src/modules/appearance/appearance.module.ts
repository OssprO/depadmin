import { Module } from '@nestjs/common';
import {
  GetCurrentPalette,
  ListPaletteSchedules,
  RemovePaletteSchedule,
  SchedulePalette,
} from './application/index.js';
import { PALETTE_SCHEDULE_REPOSITORY } from './domain/index.js';
import { AppearanceController } from './http/appearance.controller.js';
import { PrismaPaletteScheduleRepository } from './infrastructure/prisma-palette-schedule.repository.js';

/** How the app looks by date (phase 30b). It needs no other module. */
@Module({
  controllers: [AppearanceController],
  providers: [
    { provide: PALETTE_SCHEDULE_REPOSITORY, useClass: PrismaPaletteScheduleRepository },
    SchedulePalette,
    RemovePaletteSchedule,
    ListPaletteSchedules,
    GetCurrentPalette,
  ],
})
export class AppearanceModule {}
