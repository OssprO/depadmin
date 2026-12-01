import type { RatesResponse, VotingRulesResponse } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { formatFullDate, formatMoney, formatMonth } from '@/lib/format';
import { ReformList } from '@/features/governance/components/ReformList';
import { parameterReformsQueryOptions, ratesQueryOptions, votingRulesQueryOptions } from '../api';
import { ParameterReformSheet } from '../components/ParameterReformSheet';
import { WithdrawRateChangeDialog } from '../components/WithdrawRateChangeDialog';
import { formatParameter, RATES, VOTING_RULES } from '../labels';

type Rate = RatesResponse['rates'][number];

/** "2027-01-01" → "2027-01": rate changes apply from the first of a month. */
const monthOf = (date: string) => date.slice(0, 7);

/** Where a value came from: the vote that approved it, or the assembly before votes in the app. */
function Agreement({
  change,
}: {
  change: { agreement: { on: string; summary: string } | null; reformId: string | null };
}) {
  if (!change.agreement) return null;
  const said = `Acordado el ${formatFullDate(change.agreement.on)}: ${change.agreement.summary}`;
  return change.reformId ? (
    <Link
      to="/parameters/reforms/$id"
      params={{ id: change.reformId }}
      className="text-muted-foreground underline underline-offset-2"
    >
      {said}
    </Link>
  ) : (
    <span className="text-muted-foreground">{said}</span>
  );
}

function RateCard({ rate }: { rate: Rate }) {
  const { title, unit } = RATES[rate.rate];
  const upcoming = rate.history.filter((change) => change.upcoming);
  const past = rate.history.filter((change) => !change.upcoming).reverse();

  return (
    <Card size="sm" role="region" aria-label={title}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{unit}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="font-heading text-2xl font-bold">
          {rate.current === null ? '—' : formatMoney(rate.current)}
        </p>
        {past[0] && <Agreement change={past[0]} />}
        {upcoming.length > 0 && (
          <ul className="flex flex-col gap-2" aria-label="Cambios programados">
            {upcoming.map((change) => (
              <li key={change.effectiveFrom} className="flex flex-col gap-0.5 border-l-2 pl-3">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    Desde {formatMonth(monthOf(change.effectiveFrom))}: {formatMoney(change.amount)}
                  </span>
                  {change.withdrawable && (
                    <WithdrawRateChangeDialog
                      rate={rate.rate}
                      from={monthOf(change.effectiveFrom)}
                      amount={change.amount}
                    />
                  )}
                </span>
                <Agreement change={change} />
              </li>
            ))}
          </ul>
        )}
        {past.length > 1 && (
          <details className="group">
            <summary className="cursor-pointer text-muted-foreground">
              Valores anteriores ({past.length - 1})
            </summary>
            <ul className="mt-2 flex flex-col gap-2">
              {past.slice(1).map((change) => (
                <li key={change.effectiveFrom} className="flex flex-col gap-0.5">
                  <span>
                    Desde {formatMonth(monthOf(change.effectiveFrom))}: {formatMoney(change.amount)}
                  </span>
                  <Agreement change={change} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

type Rule = VotingRulesResponse[number];

function RuleCard({ rule }: { rule: Rule }) {
  const { title, unit } = VOTING_RULES[rule.rule];
  const upcoming = rule.history.filter((change) => change.upcoming);
  const past = rule.history.filter((change) => !change.upcoming).reverse();
  return (
    <Card size="sm" role="region" aria-label={title}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{unit}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="font-heading text-2xl font-bold">
          {formatParameter(rule.rule, rule.current)}
        </p>
        {past[0] && <Agreement change={past[0]} />}
        {upcoming.map((change) => (
          <span key={change.effectiveFrom} className="flex flex-col gap-0.5 border-l-2 pl-3">
            <span className="font-medium">
              Desde {formatMonth(monthOf(change.effectiveFrom))}:{' '}
              {formatParameter(rule.rule, change.value)}
            </span>
            <Agreement change={change} />
          </span>
        ))}
      </CardContent>
    </Card>
  );
}

/** The parameters' reforms: what is proposed, voted and waits to be applied. */
function ParameterReforms() {
  const query = useQuery(parameterReformsQueryOptions);
  const data = query.data;
  return (
    <Card size="sm" role="region" aria-label="Cambios por votación">
      <CardHeader>
        <CardTitle>Cambios por votación</CardTitle>
        <CardDescription>
          Quien lleva la administración propone el cambio, con el mes desde el que aplica. Si se
          aprueba, lo aplica desde ese mes o uno posterior.
        </CardDescription>
        {data?.canPropose && (
          <CardAction>
            <ParameterReformSheet />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {query.isPending && <p className="text-muted-foreground">Cargando…</p>}
        {query.isError && <p className="text-muted-foreground">No se pudieron cargar.</p>}
        {data && data.reforms.length === 0 && (
          <p className="text-muted-foreground">Todavía no hay cambios propuestos.</p>
        )}
        {data && data.reforms.length > 0 && <ReformList reforms={data.reforms} />}
      </CardContent>
    </Card>
  );
}

/**
 * What the building agreed: its rates and the rules of its votes (ADR-0031, ADR-0038). Everyone
 * reads them; they change by vote, and the shift administrator applies what was approved.
 */
export function ParametersPage() {
  const rates = useQuery(ratesQueryOptions);
  const rules = useQuery(votingRulesQueryOptions);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">Parámetros</h1>
      <p className="text-muted-foreground">
        La cuota, las tarifas y las reglas de las votaciones cambian por votación de los dueños.
      </p>
      <ParameterReforms />
      <h2 className="font-heading font-bold">Tarifas</h2>
      {rates.isPending && <p className="text-muted-foreground">Cargando…</p>}
      {rates.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-muted-foreground">No se pudieron cargar las tarifas.</p>
          <Button variant="outline" size="sm" onClick={() => void rates.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {rates.isSuccess && (
        <div className="grid gap-4 md:grid-cols-2">
          {rates.data.rates.map((rate) => (
            <RateCard key={rate.rate} rate={rate} />
          ))}
        </div>
      )}
      <h2 className="font-heading font-bold">Votaciones</h2>
      {rules.isSuccess && (
        <div className="grid gap-4 md:grid-cols-2">
          {rules.data.map((rule) => (
            <RuleCard key={rule.rule} rule={rule} />
          ))}
        </div>
      )}
    </div>
  );
}
