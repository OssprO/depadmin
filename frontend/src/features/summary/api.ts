import { summarySchema } from '@depadmin/shared';
import { queryOptions } from '@tanstack/react-query';
import { apiFetch, getJson } from '@/lib/http';
import type { Period } from './period';

const query = ({ from, to }: Period) => new URLSearchParams({ from, to }).toString();

/** The summary of a period (phase 28); it changes as the books do. */
export const summaryQueryOptions = (period: Period) =>
  queryOptions({
    queryKey: ['summary', period.from, period.to],
    queryFn: () => getJson(`/summary?${query(period)}`, summarySchema),
  });

export async function fetchSummaryPdf(period: Period): Promise<File> {
  const response = await apiFetch(`/summary.pdf?${query(period)}`);
  return new File([await response.blob()], `resumen-${period.from}-a-${period.to}.pdf`, {
    type: 'application/pdf',
  });
}
