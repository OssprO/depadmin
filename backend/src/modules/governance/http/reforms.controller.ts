import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  type DocumentKind,
  documentKindSchema,
  type PendingVotes,
  type Reform as ReformResponse,
  type ReformDraftRequest,
  reformDraftRequestSchema,
  type ReformSummary,
  type ReformsResponse,
  type VoteRequest,
  voteRequestSchema,
} from '@depadmin/shared';
import { z } from 'zod';
import { CurrentActor } from '../../../platform/http/auth.js';
import { ZodValidationPipe } from '../../../platform/http/zod-validation.pipe.js';
import { type Actor, UnitNumber } from '../../../shared-kernel/index.js';
import {
  CastVote,
  EditReform,
  ListReforms,
  PendingVotes as PendingVotesQuery,
  ProposeReform,
  PublishReform,
  ReadReform,
  type ReformDetail,
  type ReformView,
  UpdateReform,
  WithdrawReform,
} from '../application/index.js';

const kindParam = new ZodValidationPipe(documentKindSchema);
const uuid = new ZodValidationPipe(z.uuid());

const toSummary = ({ reform, tally }: ReformView): ReformSummary => ({
  id: reform.id,
  kind: reform.kind,
  title: reform.title,
  status: reform.status,
  baseVersion: reform.baseVersion,
  proposerUnit: reform.proposerUnit.value as ReformSummary['proposerUnit'],
  publishedAt: reform.publishedAt && String(reform.publishedAt),
  closesOn: reform.closesOn && String(reform.closesOn),
  decidedAt: reform.decidedAt && String(reform.decidedAt),
  tally,
});

const toReform = (detail: ReformDetail): ReformResponse => ({
  ...toSummary(detail),
  reason: detail.reform.reason,
  text: detail.reform.text,
  baseText: detail.baseText,
  majority: detail.reform.majority,
  resultingVersion: detail.resultingVersion,
  votes: UnitNumber.all().map((unit) => {
    const vote = detail.reform.votes.find((cast) => cast.unit.value === unit.value);
    return {
      unit: unit.value as ReformSummary['proposerUnit'],
      active: detail.active.some((other) => other.value === unit.value),
      vote: vote ? { inFavor: vote.inFavor, votedAt: String(vote.votedAt) } : null,
    };
  }),
  can: detail.can,
});

/**
 * Reforms and votes (phase 27, ADR-0038): the shift administrator proposes, the owners vote,
 * and everyone with a session reads them and their votes.
 */
@Controller()
export class ReformsController {
  constructor(
    private readonly list: ListReforms,
    private readonly read: ReadReform,
    private readonly propose: ProposeReform,
    private readonly edit: EditReform,
    private readonly publish: PublishReform,
    private readonly castVote: CastVote,
    private readonly withdraw: WithdrawReform,
    private readonly update: UpdateReform,
    private readonly pending: PendingVotesQuery,
  ) {}

  @Get('documents/:kind/reforms')
  async reformsOf(
    @CurrentActor() actor: Actor,
    @Param('kind', kindParam) kind: DocumentKind,
  ): Promise<ReformsResponse> {
    const { canPropose, reforms } = await this.list.execute(actor, kind);
    return { canPropose, reforms: reforms.map(toSummary) };
  }

  @Post('documents/:kind/reforms')
  async proposeReform(
    @CurrentActor() actor: Actor,
    @Param('kind', kindParam) kind: DocumentKind,
    @Body(new ZodValidationPipe(reformDraftRequestSchema)) body: ReformDraftRequest,
  ): Promise<ReformResponse> {
    const reform = await this.propose.execute(actor, kind, body);
    return toReform(await this.read.execute(actor, reform.id));
  }

  /** Declared before `reforms/:id`, which would take «pending» for an id. */
  @Get('reforms/pending')
  async pendingVotes(@CurrentActor() actor: Actor): Promise<PendingVotes> {
    return (await this.pending.execute(actor)).map((reform) => ({
      id: reform.id,
      kind: reform.kind,
      title: reform.title,
      closesOn: String(reform.closesOn),
    }));
  }

  @Get('reforms/:id')
  async reform(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
  ): Promise<ReformResponse> {
    return toReform(await this.read.execute(actor, id));
  }

  @Put('reforms/:id')
  async editReform(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(reformDraftRequestSchema)) body: ReformDraftRequest,
  ): Promise<ReformResponse> {
    await this.edit.execute(actor, id, body);
    return toReform(await this.read.execute(actor, id));
  }

  @Post('reforms/:id/publish')
  @HttpCode(200)
  async publishReform(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
  ): Promise<ReformResponse> {
    await this.publish.execute(actor, id);
    return toReform(await this.read.execute(actor, id));
  }

  @Post('reforms/:id/votes')
  @HttpCode(200)
  async vote(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(voteRequestSchema)) body: VoteRequest,
  ): Promise<ReformResponse> {
    await this.castVote.execute(actor, id, body.inFavor);
    return toReform(await this.read.execute(actor, id));
  }

  @Post('reforms/:id/withdraw')
  @HttpCode(200)
  async withdrawReform(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
  ): Promise<ReformResponse> {
    await this.withdraw.execute(actor, id);
    return toReform(await this.read.execute(actor, id));
  }

  @Post('reforms/:id/update')
  @HttpCode(200)
  async updateReform(
    @CurrentActor() actor: Actor,
    @Param('id', uuid) id: string,
  ): Promise<ReformResponse> {
    await this.update.execute(actor, id);
    return toReform(await this.read.execute(actor, id));
  }
}
