import { Global, Module } from '@nestjs/common';
import { JobRunLog } from './job-run-log.js';
import { JobRunner } from './job-runner.js';

/** The scheduled jobs' runner, for every module's jobs/ folder. */
@Global()
@Module({ providers: [JobRunner, JobRunLog], exports: [JobRunner] })
export class JobsModule {}
