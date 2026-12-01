import {
  type Instant,
  type LocalDate,
  longDate,
  type OutgoingEmail,
} from '../../../shared-kernel/index.js';
import { accountsText, type EmailRecipient } from '../../identity/application/index.js';
import type { Notice, NoticeAuthor } from '../domain/index.js';

/** Where the email's button leads. */
export const NOTICES_PATH = '/notices';

/** An email that waits longer would arrive as old news. */
const SEND_WITHIN_DAYS = 3;

const byWhom = (author: NoticeAuthor) =>
  author.role === 'OWNER'
    ? `El administrador en turno (depto ${author.unit.value})`
    : 'El superadmin';

/**
 * A notice by email (ADR-0034), to an address that confirmed it and did not turn notices
 * off. Unlike the security emails it carries the text: whoever writes it is warned that it
 * goes by email. It names the accounts it reaches, because one person may have two, and it
 * goes out within 3 days or, for one with a last day, by the day after it, or not at all.
 */
export function noticeEmail(
  notice: Notice,
  recipient: EmailRecipient,
  today: LocalDate,
  now: Instant,
): OutgoingEmail {
  const { expiresOn } = notice;
  const days = expiresOn
    ? Math.min(SEND_WITHIN_DAYS, today.daysUntil(expiresOn) + 1)
    : SEND_WITHIN_DAYS;
  return {
    kind: 'NOTICE',
    to: recipient.address,
    subject: `Aviso: ${notice.title}`,
    paragraphs: [
      `${byWhom(notice.author)} publicó este aviso en DepAdmin, la app de tu edificio:`,
      `«${notice.title}»`,
      ...notice.lines,
      ...(expiresOn ? [`Vigente hasta el ${longDate(expiresOn)}.`] : []),
      `Te llega por ${accountsText(recipient)}. Puedes dejar de recibir los avisos por correo en «Mi cuenta», o con el enlace del final.`,
    ],
    action: { label: 'Ver los avisos', path: NOTICES_PATH },
    urgent: false,
    sendBy: now.plusDays(days),
    unsubscribe: recipient.unsubscribe,
  };
}
