import { Controller, Get } from '@nestjs/common';
import type { Dashboard } from '@depadmin/shared';
import { CurrentActor } from '../../../platform/http/auth.js';
import type { Actor } from '../../../shared-kernel/index.js';
import { GetDashboard } from '../application/index.js';
import { toDashboard } from './dashboard.presenter.js';

/** The home's widgets in one request (phase 41); everyone signed in reads their own. */
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: GetDashboard) {}

  @Get()
  async get(@CurrentActor() actor: Actor): Promise<Dashboard> {
    return toDashboard(await this.dashboard.execute(actor));
  }
}
