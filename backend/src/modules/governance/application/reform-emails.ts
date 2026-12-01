import { type Instant, longDate, type OutgoingEmail } from '../../../shared-kernel/index.js';
import { accountsText, type EmailRecipient } from '../../identity/application/index.js';
import { type DocumentKind, type Reform, type Tally, UNIT_COUNT } from '../domain/index.js';

/** The reform's page in the app. */
const SLUGS: Record<DocumentKind, string> = {
  HOUSE_RULES: 'house-rules',
  AGREEMENTS: 'agreements',
};

export const reformPath = (reform: Reform) =>
  reform.kind
    ? `/rules/${SLUGS[reform.kind]}/reforms/${reform.id}`
    : `/parameters/reforms/${reform.id}`;

const OF_DOCUMENT: Record<DocumentKind, string> = {
  HOUSE_RULES: 'del reglamento interno',
  AGREEMENTS: 'de la ley de acuerdos',
};

/** «del reglamento interno», or «de los parámetros del edificio» for a rate or a rule. */
const ofTarget = (reform: Reform) =>
  reform.kind ? OF_DOCUMENT[reform.kind] : 'de los parámetros del edificio';

/** A vote takes days; an email that waits longer than this would come late to it. */
const SEND_WITHIN_DAYS = 3;

const footer = (recipient: EmailRecipient) =>
  `Te llega por ${accountsText(recipient)}. Puedes dejar de recibir los correos de las votaciones en «Mi cuenta», o con el enlace del final.`;

/** To the owners: a reform is open to their vote (ADR-0038). */
export function reformPublishedEmail(
  reform: Reform,
  recipient: EmailRecipient,
  now: Instant,
): OutgoingEmail {
  return {
    kind: 'REFORM_PUBLISHED',
    to: recipient.address,
    subject: `Votación: ${reform.title}`,
    paragraphs: [
      `El administrador en turno (depto ${reform.proposerUnit.value}) propone una reforma ${ofTarget(reform)} en DepAdmin, la app de tu edificio:`,
      `«${reform.title}»`,
      reform.reason,
      `Cada depto vota una vez, a favor o en contra, hasta el ${reform.closesOn ? longDate(reform.closesOn) : ''}. Se aprueba con ${reform.majority} de los ${UNIT_COUNT} deptos a favor.`,
      footer(recipient),
    ],
    action: { label: 'Ver la reforma y votar', path: reformPath(reform) },
    urgent: false,
    sendBy: now.plusDays(SEND_WITHIN_DAYS),
    unsubscribe: recipient.unsubscribe,
  };
}

/** To everyone: how the vote ended. */
export function reformDecidedEmail(
  reform: Reform,
  tally: Tally,
  version: number | null,
  recipient: EmailRecipient,
  now: Instant,
): OutgoingEmail {
  const approved = reform.status === 'APPROVED';
  return {
    kind: 'REFORM_DECIDED',
    to: recipient.address,
    subject: `${approved ? 'Reforma aprobada' : 'Reforma rechazada'}: ${reform.title}`,
    paragraphs: [
      approved
        ? `La reforma «${reform.title}» ${ofTarget(reform)} se aprobó, con ${tally.inFavor} de los ${UNIT_COUNT} deptos a favor.`
        : `La reforma «${reform.title}» ${ofTarget(reform)} no alcanzó la mayoría: ${tally.inFavor} a favor y ${tally.against} en contra.`,
      approved && version !== null
        ? `Desde hoy es la versión ${version}, la vigente.`
        : approved
          ? 'El administrador en turno la aplica desde el mes que se votó, o uno posterior.'
          : 'No cambia nada.',
      footer(recipient),
    ],
    action: { label: 'Ver la reforma', path: reformPath(reform) },
    urgent: false,
    sendBy: now.plusDays(SEND_WITHIN_DAYS),
    unsubscribe: recipient.unsubscribe,
  };
}
