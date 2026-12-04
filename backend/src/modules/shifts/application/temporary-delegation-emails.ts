import {
  type Instant,
  type LocalDate,
  longDate,
  type OutgoingEmail,
} from '../../../shared-kernel/index.js';
import { accountsText, type EmailRecipient } from '../../identity/application/index.js';
import type { TemporaryDelegation } from '../domain/index.js';

// The emails of a temporary delegation (ADR-0045): the minimum, deptos by number and the
// days, under the shift reminders' preference, with a link to the app to answer there.

const days = (delegation: TemporaryDelegation): string =>
  delegation.endsOn
    ? `del ${longDate(delegation.startsOn)} al ${longDate(delegation.endsOn)}`
    : `desde el ${longDate(delegation.startsOn)} hasta que la retome, a más tardar el ${longDate(delegation.lastDay)}`;

const footer = (recipient: EmailRecipient) =>
  `Te llega por ${accountsText(recipient)}. Puedes dejar de recibir los recordatorios del turno por correo en «Mi cuenta», o con el enlace del final.`;

/** To the depto asked to cover: answer in the app before it expires. */
export function requestEmail(
  delegation: TemporaryDelegation,
  recipient: EmailRecipient,
): OutgoingEmail {
  return {
    kind: 'TEMPORARY_DELEGATION_REQUESTED',
    to: recipient.address,
    subject: 'Te piden cubrir la administración',
    paragraphs: [
      `El depto ${delegation.administratorUnit.value}, que lleva la administración, te pide que la cubras ${days(delegation)}.`,
      'Acepta o rechaza en la app, en «Pendientes». Si nadie responde en 48 horas, la solicitud vence.',
      footer(recipient),
    ],
    action: { label: 'Responder', path: '/' },
    urgent: true,
    sendBy: delegation.expiresAt,
    unsubscribe: recipient.unsubscribe,
  };
}

/** To the administrator who asked: the answer. */
export function answerEmail(
  delegation: TemporaryDelegation,
  recipient: EmailRecipient,
  today: LocalDate,
  now: Instant,
): OutgoingEmail {
  const accepted = delegation.status === 'ACCEPTED';
  return {
    kind: accepted ? 'TEMPORARY_DELEGATION_ACCEPTED' : 'TEMPORARY_DELEGATION_REJECTED',
    to: recipient.address,
    subject: accepted
      ? `El depto ${delegation.delegateUnit.value} cubrirá la administración`
      : `El depto ${delegation.delegateUnit.value} no puede cubrir la administración`,
    paragraphs: [
      accepted
        ? `El depto ${delegation.delegateUnit.value} aceptó cubrir la administración ${days(delegation)}. Puedes retomarla cuando quieras desde «Turnos».`
        : `El depto ${delegation.delegateUnit.value} rechazó cubrir la administración. Puedes pedírselo a otro depto desde «Turnos».`,
      footer(recipient),
    ],
    action: { label: 'Abrir Turnos', path: '/shifts' },
    urgent: false,
    sendBy: now.plusDays(today.daysUntil(delegation.lastCoveredDay) + 1),
    unsubscribe: recipient.unsubscribe,
  };
}
