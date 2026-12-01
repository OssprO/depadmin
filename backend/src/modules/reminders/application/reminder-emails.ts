import {
  capitalized,
  type Instant,
  listOf,
  LocalDate,
  longDate,
  Money,
  monthAndYear,
  monthName,
  monthsText,
  type OutgoingEmail,
  pesos,
  type YearMonth,
} from '../../../shared-kernel/index.js';
import {
  accountsText,
  type EmailAudience,
  type EmailRecipient,
  type EmailTopic,
} from '../../identity/application/index.js';
import type { Due, Reminder, Successor } from '../domain/index.js';

// What each reminder says (ADR-0035). Like the notices, they name the accounts they reach
// and carry a way out; unlike them, a payment reminder names amounts, which only its own
// depto receives. Never a neighbour's name.

/** Earlier months named one by one, up to this many; more are counted. */
const MONTHS_NAMED = 4;

/** Which preference each reminder answers to. */
export function topicOf(reminder: Reminder): EmailTopic {
  return reminder.kind === 'PAYMENT' ? 'PAYMENT_REMINDERS' : 'SHIFT_REMINDERS';
}

/**
 * Whom it is for: what a depto owes, to its owner and its read-only users (a tenant may be
 * who pays); the shift's tasks, to the depto's owner; a month left open, to the superadmin.
 */
export function audienceOf(reminder: Reminder): EmailAudience {
  if (reminder.kind === 'MONTH_LEFT_OPEN') return { roles: ['SUPERADMIN'] };
  if (reminder.kind === 'PAYMENT') return { roles: ['OWNER', 'READER'], unit: reminder.unit };
  return { roles: ['OWNER'], unit: reminder.unit };
}

const TOPIC_TEXT: Record<EmailTopic, string> = {
  NOTICES: 'los avisos',
  PAYMENT_REMINDERS: 'los recordatorios de pago',
  SHIFT_REMINDERS: 'los recordatorios del turno',
  VOTES: 'las votaciones',
};

interface Content {
  readonly subject: string;
  readonly paragraphs: readonly string[];
  readonly action: OutgoingEmail['action'];
}

/** The email of a reminder to one address. It is of no use after the reminder's last day. */
export function reminderEmail(
  reminder: Reminder,
  recipient: EmailRecipient,
  today: LocalDate,
  now: Instant,
): OutgoingEmail {
  const { subject, paragraphs, action } = contentOf(reminder);
  return {
    kind: `REMINDER_${reminder.kind}`,
    to: recipient.address,
    subject,
    paragraphs: [
      ...paragraphs,
      `Te llega por ${accountsText(recipient)}. Puedes dejar de recibir ${TOPIC_TEXT[topicOf(reminder)]} por correo en «Mi cuenta», o con el enlace del final.`,
    ],
    action,
    urgent: false,
    sendBy: now.plusDays(today.daysUntil(reminder.until) + 1),
    unsubscribe: recipient.unsubscribe,
  };
}

function contentOf(reminder: Reminder): Content {
  switch (reminder.kind) {
    case 'PAYMENT':
      return payment(reminder.unit.value, reminder.month, reminder.dues);
    case 'SHIFT_STARTS':
      return shiftStarts(reminder.unit.value, reminder.month, reminder.through);
    case 'HANDOVER':
      return handover(reminder.unit.value, reminder.until, reminder.next, reminder.toClose);
    case 'HANDOVER_UNCOVERED':
      return uncovered(reminder.until, reminder.next);
    case 'CLOSE_MONTHS':
      return closeMonths(reminder.months, reminder.until);
    case 'CLOSE_LAST_DAY':
      return closeLastDay(reminder.months, reminder.until);
    case 'MONTH_LEFT_OPEN':
      return leftOpen(reminder.month);
  }
}

function payment(unit: number, month: YearMonth, dues: readonly Due[]): Content {
  const total = Money.sum(dues.map((due) => due.outstanding));
  const current = dues.filter((due) => due.month.equals(month));
  const earlier = dues.filter((due) => due.month.isBefore(month));
  const lines: string[] = [];
  if (current.length > 0) lines.push(`De ${monthAndYear(month)}: ${chargesText(current)}.`);
  if (earlier.length > 0) {
    const months = [...new Map(earlier.map((due) => [String(due.month), due.month])).values()];
    const which =
      months.length <= MONTHS_NAMED
        ? monthsText(months)
        : `${months.length} meses, desde ${monthAndYear(months[0]!)}`;
    lines.push(
      `De antes: ${pesos(Money.sum(earlier.map((due) => due.outstanding)))}, de ${which}.`,
    );
  }
  if (current.length > 0 && earlier.length > 0) lines.push(`En total: ${pesos(total)}.`);
  return {
    subject: `Depto ${unit}: ${pesos(total)} por pagar`,
    paragraphs: [
      `Este es el recordatorio de cada mes de DepAdmin, la app de tu edificio. El depto ${unit} tiene por pagar:`,
      ...lines,
      'Si ya pagaste, quizá falta que el administrador en turno lo registre. En la app ves los pagos que ya están.',
    ],
    action: { label: 'Ver el estado de cuenta', path: `/accounts/${unit}` },
  };
}

/** «$700 de cuota», «$700 de cuota y $500 de multa por saltar el turno». */
function chargesText(dues: readonly Due[]): string {
  const byType = (type: Due['type']) =>
    Money.sum(dues.filter((due) => due.type === type).map((due) => due.outstanding));
  const parts = [];
  const fee = byType('MAINTENANCE_FEE');
  const penalty = byType('SHIFT_SKIP_PENALTY');
  if (fee.isPositive()) parts.push(`${pesos(fee)} de cuota`);
  if (penalty.isPositive()) parts.push(`${pesos(penalty)} de multa por saltar el turno`);
  return parts.join(' y ');
}

function shiftStarts(unit: number, first: YearMonth, through: YearMonth): Content {
  const start = LocalDate.firstOf(first);
  return {
    subject: `Tu turno de administrador empieza el ${start.day} de ${monthName(first)}`,
    paragraphs: [
      `Del ${longDate(start)} al ${longDate(LocalDate.lastOf(through))}, el depto ${unit} administra el edificio en DepAdmin.`,
      'En tu turno registras los ingresos y egresos de cada mes y lo cierras cuando termina. Al final entregas el turno al depto que sigue. La guía de la app explica cada paso.',
    ],
    action: { label: 'Ver la guía', path: '/help' },
  };
}

function handover(
  unit: number,
  lastDay: LocalDate,
  next: Successor,
  toClose: readonly YearMonth[],
): Content {
  const ends = LocalDate.lastOf(next.from.previous());
  return {
    subject: `Tu turno termina el ${ends.day} de ${monthName(ends.yearMonth)}`,
    paragraphs: [
      `El turno del depto ${unit} termina el ${longDate(ends)}. Tu entrega es hasta el ${longDate(lastDay)}:`,
      ...(toClose.length > 0 ? [`Cierra ${monthsText(toClose)}, con todos sus movimientos.`] : []),
      successorText(next),
      `Después del ${longDate(lastDay)}, solo el superadmin puede cerrar tus meses o registrar la entrega.`,
    ],
    action: { label: 'Ir a Turnos', path: '/shifts' },
  };
}

function successorText(next: Successor): string {
  const months = monthsText(next.from.through(next.through));
  if (next.administrators.length === 0) {
    return `${capitalized(months)} le tocan al depto ${next.scheduled.value}, que está inactivo: elige en «Turnos» quién los cubre.`;
  }
  if (next.delegated) {
    const deptos = next.administrators.map((unit) => String(unit.value));
    return `Ya quedó registrado quién sigue: ${deptos.length === 1 ? 'el depto' : 'los deptos'} ${listOf(deptos)}.`;
  }
  return `Sigue el depto ${next.scheduled.value}, con ${months}. Si no va a tomar el turno, regístralo en «Turnos»: lo cubres tú o el depto que elijas.`;
}

function uncovered(lastDay: LocalDate, next: Successor): Content {
  const month = capitalized(monthName(next.from));
  return {
    subject: `${month} no tiene responsable`,
    paragraphs: [
      `${month} empezó sin responsable: le toca al depto ${next.scheduled.value}, que está inactivo.`,
      `Como depto saliente, elige en «Turnos» quién cubre ${monthsText(next.from.through(next.through))}. Tienes hasta el ${longDate(lastDay)}; después lo asigna el superadmin.`,
    ],
    action: { label: 'Ir a Turnos', path: '/shifts' },
  };
}

function closeMonths(months: readonly YearMonth[], lastDay: LocalDate): Content {
  const one = months.length === 1;
  return {
    subject: `Cierra ${monthsText(months)}`,
    paragraphs: [
      `${capitalized(monthsText(months))} ya ${one ? 'terminó y sigue abierto' : 'terminaron y siguen abiertos'} en DepAdmin.`,
      `Ciérra${one ? 'lo' : 'los'} cuando ${one ? 'tenga' : 'tengan'} todos sus movimientos: al cerrar un mes queda su reporte. Tienes hasta el ${longDate(lastDay)}; después solo el superadmin puede cerrar${one ? 'lo' : 'los'}.`,
    ],
    action: bookOf(months[0]!),
  };
}

function closeLastDay(months: readonly YearMonth[], today: LocalDate): Content {
  return {
    subject: `Último día para cerrar ${monthsText(months)}`,
    paragraphs: [
      `El ${longDate(today)} es tu último día para cerrar ${monthsText(months)} en DepAdmin. Después solo el superadmin puede hacerlo.`,
    ],
    action: bookOf(months[0]!),
  };
}

function leftOpen(month: YearMonth): Content {
  const name = capitalized(monthAndYear(month));
  return {
    subject: `${name} quedó abierto`,
    paragraphs: [
      `${name} ya terminó y sigue abierto, y ningún depto puede cerrarlo: terminó el plazo de quien lo administró.`,
      'Como superadmin, revisa sus movimientos y ciérralo, o pregunta a quien lo administró si falta algo.',
    ],
    action: bookOf(month),
  };
}

const bookOf = (month: YearMonth) => ({ label: 'Ir al libro', path: `/book/${month}` });
