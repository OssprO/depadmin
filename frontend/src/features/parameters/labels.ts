import type { ParameterName, RateNameValue, VotingRuleName } from '@depadmin/shared';
import { formatMoney } from '@/lib/format';

/** Each rate as the building calls it, and what one unit of it is. */
export const RATES: Record<RateNameValue, { readonly title: string; readonly unit: string }> = {
  maintenanceFee: { title: 'Cuota de mantenimiento', unit: 'por depto, cada mes' },
  cleaningPerVisit: { title: 'Limpieza', unit: 'por visita' },
  garbageWeekly: { title: 'Basura', unit: 'por semana' },
  shiftSkipPenalty: { title: 'Multa por no tomar el turno', unit: 'por cada mes que no toma' },
};

/** The rules of the votes (ADR-0038), voted like the rates. */
export const VOTING_RULES: Record<
  VotingRuleName,
  { readonly title: string; readonly unit: string }
> = {
  votingMajority: { title: 'Mayoría para aprobar', unit: 'deptos a favor, de los 10' },
  votingDays: { title: 'Plazo para votar', unit: 'días desde que se publica' },
};

export const PARAMETERS: Record<ParameterName, { readonly title: string; readonly unit: string }> =
  { ...RATES, ...VOTING_RULES };

/** A parameter's value as people read it: «$750.00», «7 deptos», «20 días». */
export function formatParameter(parameter: ParameterName, value: number): string {
  if (parameter === 'votingMajority') return value === 1 ? '1 depto' : `${value} deptos`;
  if (parameter === 'votingDays') return value === 1 ? '1 día' : `${value} días`;
  return formatMoney(value);
}
