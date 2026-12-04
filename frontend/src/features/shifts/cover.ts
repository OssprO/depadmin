import type { TemporaryDelegation } from '@depadmin/shared';
import { formatDay, formatFullDate, formatTime } from '@/lib/format';

// The words of a temporary delegation (phase 35, ADR-0045), shared by Inicio, Turnos and
// «Pendientes».

/** «del 5 de diciembre de 2026 al 9 de diciembre de 2026», or until taken back. */
export function coverDays(cover: Pick<TemporaryDelegation, 'startsOn' | 'endsOn' | 'lastDay'>) {
  return cover.endsOn
    ? `del ${formatFullDate(cover.startsOn)} al ${formatFullDate(cover.endsOn)}`
    : `desde el ${formatFullDate(cover.startsOn)} hasta que la retome (a más tardar el ${formatFullDate(cover.lastDay)})`;
}

/** Where it stands, as everyone reads it. */
export function describeCover(cover: TemporaryDelegation): string {
  const { administratorUnit: admin, delegateUnit: delegate } = cover;
  switch (cover.state) {
    case 'PENDING':
      return `Depto ${admin} le pidió a Depto ${delegate} cubrir la administración ${coverDays(cover)}. Espera respuesta hasta el ${formatDay(cover.expiresAt)}, ${formatTime(cover.expiresAt)}.`;
    case 'SCHEDULED':
      return `Depto ${delegate} cubrirá la administración ${coverDays({ ...cover, startsOn: cover.coversFrom ?? cover.startsOn })}.`;
    case 'ACTIVE':
      return cover.endsOn
        ? `Lo cubre Depto ${delegate} hasta el ${formatFullDate(cover.endsOn)}.`
        : `Lo cubre Depto ${delegate} hasta que Depto ${admin} la retome, a más tardar el ${formatFullDate(cover.lastDay)}.`;
  }
}

/** The text «Avisar por WhatsApp» starts with: short, with the app's address. */
export function whatsAppLink(
  request: { delegateUnit: number; startsOn: string; endsOn: string | null; lastDay: string },
  administratorUnit: number,
  origin: string,
): string {
  const text = `Hola, Depto ${request.delegateUnit}: soy Depto ${administratorUnit}. Te pedí en DepAdmin que cubras la administración ${coverDays(request)}. Acepta o rechaza en «Pendientes»: ${origin}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
