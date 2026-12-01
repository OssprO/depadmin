import { Injectable } from '@nestjs/common';
import { fromDbDate, toDbDate } from '../../../platform/prisma/db-values.js';
import { PrismaDatabase } from '../../../platform/prisma/prisma-database.js';
import type { LocalDate } from '../../../shared-kernel/index.js';
import {
  isVotingRule,
  type VotingRuleName,
  VotingRules,
  type VotingRulesRepository,
} from '../domain/index.js';

@Injectable()
export class PrismaVotingRulesRepository implements VotingRulesRepository {
  constructor(private readonly database: PrismaDatabase) {}

  async load(): Promise<VotingRules> {
    const rows = await this.database.db.votingRuleChange.findMany();
    return VotingRules.restore(
      rows.flatMap((row) =>
        isVotingRule(row.rule)
          ? [
              {
                rule: row.rule,
                effectiveFrom: fromDbDate(row.effectiveFrom),
                value: row.value,
                agreement: { on: fromDbDate(row.agreedOn), summary: row.agreement },
                reformId: row.reformId,
              },
            ]
          : [],
      ),
    );
  }

  async add(change: Parameters<VotingRulesRepository['add']>[0]): Promise<void> {
    await this.database.db.votingRuleChange.create({
      data: {
        rule: change.rule,
        effectiveFrom: toDbDate(change.effectiveFrom),
        value: change.value,
        agreedOn: toDbDate(change.agreement.on),
        agreement: change.agreement.summary,
        reformId: change.reformId,
      },
    });
  }

  async remove(rule: VotingRuleName, effectiveFrom: LocalDate): Promise<void> {
    await this.database.db.votingRuleChange.delete({
      where: { rule_effectiveFrom: { rule, effectiveFrom: toDbDate(effectiveFrom) } },
    });
  }
}
