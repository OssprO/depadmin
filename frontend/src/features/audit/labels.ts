import type {
  DocumentKind,
  AuditLogEntry,
  AuditValue,
  DelegationReason,
  LegalDocument,
  FieldChange,
  PaletteId,
  ParameterName,
  PaymentMethod,
  RateNameValue,
  ReformStatus,
  Role,
} from '@depadmin/shared';
import { PALETTES } from '@depadmin/shared';
import {
  formatDay,
  formatFullDate,
  formatLocalDate,
  formatMoney,
  formatMonth,
  formatMonthShort,
  formatTime,
  formatWeek,
} from '@/lib/format';
import { ROLES } from '@/lib/user-label';
import { CATEGORIES, PAYMENT_METHOD_LABELS } from '../book/labels';
import { DOCUMENT_TITLES, REFORM_STATUS } from '../governance/labels';
import { PARAMETERS, RATES } from '../parameters/labels';
import { LEGAL_TITLES } from '../legal/labels';
import { REASONS } from '../shifts/labels';

// Spanish text for the audit log. Codes come from the backend's use cases; an unknown one
// is shown as is, so a newer API never breaks the screen.

const ACTIONS: Record<string, string> = {
  USER_PASSWORD_CHANGED: 'Contraseña cambiada',
  USER_PASSWORD_RESET: 'Contraseña temporal generada',
  USER_CREATED: 'Usuario creado',
  USER_ACCESS_CHANGED: 'Acceso cambiado',
  USER_DISABLED: 'Usuario desactivado',
  USER_ENABLED: 'Usuario reactivado',
  USER_EMAIL_REQUESTED: 'Correo por confirmar',
  USER_EMAIL_CONFIRMED: 'Correo confirmado',
  USER_EMAIL_REMOVED: 'Correo quitado',
  USER_PASSWORD_RECOVERED: 'Contraseña recuperada por correo',
  USER_EMAIL_TOPICS_CHANGED: 'Correos que recibe',
  USER_UNSUBSCRIBED: 'Dejó de recibir avisos desde el correo',
  SESSION_CLOSED: 'Sesión cerrada desde Mi cuenta',
  UNIT_DEACTIVATED: 'Depto marcado inactivo',
  UNIT_REACTIVATED: 'Depto reactivado',
  UNIT_OWNER_RENAMED: 'Propietario actualizado',
  OPENING_BALANCE_SET: 'Carga inicial',
  SHIFT_DELEGATION_CREATED: 'Turno delegado',
  SHIFT_DELEGATION_CANCELLED: 'Delegación cancelada',
  CHARGE_ADDED: 'Cargo agregado',
  CHARGE_REMOVED: 'Cargo retirado',
  CASH_MOVEMENT_ADDED: 'Movimiento agregado',
  CASH_MOVEMENT_REVISED: 'Movimiento corregido',
  CASH_MOVEMENT_REMOVED: 'Movimiento borrado',
  ATTACHMENT_ADDED: 'Comprobante agregado',
  ATTACHMENT_REMOVED: 'Comprobante quitado',
  MONTH_OPENED: 'Mes abierto',
  MONTH_CLOSED: 'Mes cerrado',
  MONTH_RESTATED: 'Saldos del mes recalculados',
  MONTH_REOPENED: 'Mes reabierto',
  REPORTING_START_SET: 'Inicio de la contabilidad',
  RATE_CHANGE_SCHEDULED: 'Cambio de tarifa',
  RATE_CHANGE_WITHDRAWN: 'Cambio de tarifa quitado',
  NOTICE_PUBLISHED: 'Aviso publicado',
  NOTICE_WITHDRAWN: 'Aviso retirado',
  PALETTE_SCHEDULED: 'Paleta programada',
  PALETTE_SCHEDULE_REMOVED: 'Paleta quitada',
  DOCUMENT_VERSION_ADDED: 'Documento capturado',
  DOCUMENT_VERSION_CORRECTED: 'Transcripción corregida',
  REFORM_PUBLISHED: 'Reforma publicada',
  REFORM_VOTE_CAST: 'Voto',
  REFORM_APPROVED: 'Reforma aprobada',
  REFORM_REJECTED: 'Reforma rechazada',
  REFORM_WITHDRAWN: 'Reforma retirada',
  REFORM_OUTDATED: 'Reforma desactualizada',
  REFORM_UPDATED: 'Reforma actualizada',
  REFORM_APPLIED: 'Cambio aplicado',
  REFORM_UNAPPLIED: 'Aplicación deshecha',
  VOTING_RULE_SCHEDULED: 'Regla de votación programada',
  VOTING_RULE_WITHDRAWN: 'Regla de votación quitada',
  LEGAL_VERSION_PUBLISHED: 'Versión publicada',
  LEGAL_VERSION_ACCEPTED: 'Aceptó',
  RECEIPT_ISSUED: 'Recibo emitido',
  TEMPORARY_DELEGATION_REQUESTED: 'Pidió que lo cubran',
  TEMPORARY_DELEGATION_ACCEPTED: 'Aceptó cubrir',
  TEMPORARY_DELEGATION_REJECTED: 'Rechazó cubrir',
  TEMPORARY_DELEGATION_WITHDRAWN: 'Retiró la solicitud',
  TEMPORARY_DELEGATION_ENDED: 'Terminó la cobertura',
  UNIT_CONTACT_ADDED: 'Contacto agregado',
  UNIT_CONTACT_REVISED: 'Contacto corregido',
  UNIT_CONTACT_REMOVED: 'Contacto quitado',
  SERVICE_ADDED: 'Servicio agregado',
  SERVICE_REVISED: 'Servicio corregido',
  SERVICE_REMOVED: 'Servicio quitado',
};

/** The kinds of entity, in the order the filter offers them. */
export const ENTITIES: Record<string, string> = {
  cash_movement: 'Movimiento',
  attachment: 'Comprobante',
  monthly_report: 'Mes',
  shift_delegation: 'Delegación',
  charge: 'Cargo',
  unit: 'Depto',
  user: 'Usuario',
  session: 'Sesión en',
  reporting_start: 'Inicio',
  opening_balance: 'Saldo inicial del depto',
  rate_change: 'Tarifa',
  notice: 'Aviso',
  palette_schedule: 'Paleta',
  governing_document: 'Documento',
  reform: 'Reforma',
  voting_rule_change: 'Regla de votación',
  legal_document: 'Términos y privacidad',
  legal_acceptance: 'Aceptación',
  receipt_issue: 'Recibo',
  temporary_delegation: 'Cobertura temporal',
  unit_contact: 'Contacto del depto',
  building_service: 'Servicio',
};

const FIELDS: Record<string, Record<string, string>> = {
  user: {
    username: 'Usuario',
    role: 'Rol',
    unit: 'Depto',
    password: 'Contraseña',
    mustChangePassword: 'Debe cambiar la contraseña',
    expiresOn: 'Vence',
    disabled: 'Desactivado',
    email: 'Correo',
    pendingEmail: 'Correo por confirmar',
    noticesByEmail: 'Avisos por correo',
    paymentRemindersByEmail: 'Recordatorios de pago por correo',
    shiftRemindersByEmail: 'Recordatorios del turno por correo',
    votesByEmail: 'Votaciones por correo',
  },
  session: { browser: 'Navegador', system: 'Sistema', startedAt: 'Inició' },
  unit: { ownerName: 'Propietario', inactivePeriods: 'Inactivo' },
  opening_balance: { debts: 'Adeudos', credit: 'Adelanto' },
  shift_delegation: {
    months: 'Meses',
    originalUnit: 'Depto en turno',
    delegateUnit: 'Depto que cubre',
    reason: 'Motivo',
    active: 'Vigente',
  },
  charge: { unit: 'Depto', month: 'Mes', type: 'Tipo', amount: 'Importe' },
  attachment: {
    movement: 'Movimiento',
    name: 'Nombre',
    mediaType: 'Tipo',
    size: 'Tamaño',
    sha256: 'Huella SHA-256',
  },
  cash_movement: {
    date: 'Fecha',
    category: 'Tipo',
    amount: 'Importe',
    unit: 'Depto',
    description: 'Descripción',
    week: 'Semana',
    paymentMethod: 'Forma de pago',
  },
  monthly_report: {
    status: 'Estado',
    openingBalance: 'Saldo inicial',
    income: 'Ingresos',
    expense: 'Egresos',
    closingBalance: 'Saldo final',
  },
  reporting_start: { month: 'Primer mes', openingBalance: 'Efectivo en caja' },
  rate_change: {
    rate: 'Tarifa',
    effectiveFrom: 'Desde',
    amount: 'Importe',
    agreedOn: 'Fecha del acuerdo',
    agreement: 'Acuerdo',
  },
  notice: { title: 'Título', body: 'Texto', expiresOn: 'Vigente hasta', withdrawn: 'Retirado' },
  unit_contact: {
    unit: 'Depto',
    name: 'Nombre',
    phone: 'Teléfono',
    email: 'Correo',
    note: 'Quién es',
  },
  building_service: {
    name: 'Servicio',
    contactName: 'Contacto',
    phone: 'Teléfono',
    notes: 'Notas',
  },
  palette_schedule: { palette: 'Paleta', from: 'Desde', to: 'Hasta' },
  governing_document: {
    version: 'Versión',
    effectiveFrom: 'Vigente desde',
    reason: 'De dónde sale',
    text: 'Texto',
  },
  reform: {
    document: 'Documento',
    baseVersion: 'Sobre la versión',
    title: 'Título',
    reason: 'Por qué se propone',
    text: 'Texto',
    status: 'Estado',
    closesOn: 'Se vota hasta',
    majority: 'Deptos a favor necesarios',
    unit: 'Depto',
    inFavor: 'A favor',
    parameter: 'Parámetro',
    value: 'Valor nuevo',
    appliesFrom: 'Desde (votado)',
    appliedFrom: 'Aplicado desde',
  },
  legal_document: { version: 'Versión', summary: 'Qué cambia', text: 'Texto' },
  legal_acceptance: { document: 'Documento', version: 'Versión' },
  receipt_issue: { folio: 'Folio', fingerprint: 'Huella', unit: 'Depto que emite' },
  temporary_delegation: {
    administratorUnit: 'Administra',
    delegateUnit: 'Cubre',
    startsOn: 'Desde',
    endsOn: 'Hasta',
    status: 'Estado',
    endedBy: 'La terminó',
  },
  voting_rule_change: {
    rule: 'Regla',
    effectiveFrom: 'Desde',
    value: 'Valor',
    agreedOn: 'Aprobada el',
    agreement: 'Votación',
  },
};

const MONTH_STATUS: Record<string, string> = { OPEN: 'Abierto', CLOSED: 'Cerrado' };

const CHARGE_TYPES: Record<string, string> = {
  MAINTENANCE_FEE: 'Cuota de mantenimiento',
  SHIFT_SKIP_PENALTY: 'Multa por no tomar turno',
};

/** "2026-10..2026-11" → "octubre 2026 a noviembre 2026"; an open range, "desde …". */
function formatMonths(value: string): string {
  return value
    .split(', ')
    .map((range) => {
      const [from = '', to = ''] = range.split('..');
      if (!to) return `desde ${formatMonth(from)}`;
      return from === to ? formatMonth(from) : `${formatMonth(from)} a ${formatMonth(to)}`;
    })
    .join('; ');
}

/** "2025-08 MAINTENANCE_FEE 60000, …" → "ago 2025 cuota $600.00; …". */
function formatDebts(value: string): string {
  return value
    .split(', ')
    .map((debt) => {
      const [month = '', type = '', centavos = '0'] = debt.split(' ');
      const what = type === 'SHIFT_SKIP_PENALTY' ? 'multa' : 'cuota';
      return `${formatMonthShort(month)} ${month.slice(0, 4)} ${what} ${formatMoney(Number(centavos))}`;
    })
    .join('; ');
}

const money = (value: string | number) => (typeof value === 'number' ? formatMoney(value) : value);

/** Field values that read better than their stored form. */
/** A whole text is kept; the log shows its start and its length. */
function longText(value: string | number): string {
  const text = String(value).replace(/\s+/g, ' ');
  const start = text.length > 80 ? `${text.slice(0, 80)}…` : text;
  return `«${start}» (${String(value).length.toLocaleString('es-MX')} caracteres)`;
}

const VALUES: Record<string, Record<string, (value: string | number) => string>> = {
  user: {
    role: (v) => ROLES[v as Role] ?? String(v),
    expiresOn: (v) => formatFullDate(String(v)),
  },
  session: { startedAt: (v) => `${formatDay(String(v))}, ${formatTime(String(v))}` },
  unit: { inactivePeriods: (v) => formatMonths(String(v)) },
  shift_delegation: {
    months: (v) => formatMonths(String(v)),
    reason: (v) => REASONS[v as DelegationReason] ?? String(v),
  },
  charge: {
    month: (v) => formatMonth(String(v)),
    type: (v) => CHARGE_TYPES[v] ?? String(v),
    amount: money,
  },
  cash_movement: {
    date: (v) => formatLocalDate(String(v)),
    category: (v) => CATEGORIES[v as keyof typeof CATEGORIES] ?? String(v),
    amount: money,
    week: (v) => formatWeek(String(v)),
    paymentMethod: (v) => PAYMENT_METHOD_LABELS[v as PaymentMethod] ?? String(v),
  },
  monthly_report: {
    status: (v) => MONTH_STATUS[v] ?? String(v),
    openingBalance: money,
    income: money,
    expense: money,
    closingBalance: money,
  },
  reporting_start: { month: (v) => formatMonth(String(v)), openingBalance: money },
  opening_balance: { debts: (v) => formatDebts(String(v)), credit: money },
  rate_change: {
    rate: (v) => RATES[v as RateNameValue]?.title ?? String(v),
    effectiveFrom: (v) => formatMonth(String(v).slice(0, 7)),
    amount: money,
    agreedOn: (v) => formatFullDate(String(v)),
  },
  notice: { expiresOn: (v) => formatFullDate(String(v)) },
  palette_schedule: {
    palette: (v) => PALETTES[v as PaletteId]?.name ?? String(v),
    from: (v) => formatFullDate(String(v)),
    to: (v) => formatFullDate(String(v)),
  },
  governing_document: {
    effectiveFrom: (v) => formatFullDate(String(v)),
    text: longText,
  },
  reform: {
    document: (v) => DOCUMENT_TITLES[v as DocumentKind] ?? String(v),
    status: (v) => REFORM_STATUS[v as ReformStatus] ?? String(v),
    closesOn: (v) => formatFullDate(String(v)),
    text: longText,
    parameter: (v) => PARAMETERS[v as ParameterName]?.title ?? String(v),
    appliesFrom: (v) => formatMonth(String(v).slice(0, 7)),
    appliedFrom: (v) => formatMonth(String(v).slice(0, 7)),
  },
  legal_document: { text: longText },
  legal_acceptance: { document: (v) => LEGAL_TITLES[v as LegalDocument] ?? String(v) },
  temporary_delegation: {
    startsOn: (v) => formatFullDate(String(v)),
    endsOn: (v) => formatFullDate(String(v)),
    status: (v) => COVER_STATUS[String(v)] ?? String(v),
    endedBy: (v) => COVER_ENDERS[String(v)] ?? String(v),
  },
  voting_rule_change: {
    rule: (v) => PARAMETERS[v as ParameterName]?.title ?? String(v),
    effectiveFrom: (v) => formatMonth(String(v).slice(0, 7)),
    agreedOn: (v) => formatFullDate(String(v)),
  },
  attachment: {
    mediaType: (v) => (v === 'application/pdf' ? 'PDF' : 'Foto'),
    size: (v) => `${(Number(v) / 1024).toLocaleString('es-MX', { maximumFractionDigits: 0 })} KB`,
  },
};

const COVER_STATUS: Record<string, string> = {
  PENDING: 'Pendiente',
  ACCEPTED: 'Aceptada',
  REJECTED: 'Rechazada',
  WITHDRAWN: 'Retirada',
  EXPIRED: 'Vencida',
  ENDED: 'Terminada',
};

const COVER_ENDERS: Record<string, string> = {
  DATE: 'La fecha',
  ADMINISTRATOR: 'Quien administra',
  DELEGATE: 'Quien cubre',
  SUPERADMIN: 'El superadmin',
};

/** Entity labels that read better than their stored form. */
const SUBJECTS: Record<string, (label: string) => string> = {
  // A rate change is labelled by the month it applies from.
  rate_change: (label) => `desde ${formatMonth(label)}`,
  notice: (label) => `«${label}»`,
  palette_schedule: (label) => `«${label}»`,
  governing_document: (label) => `«${DOCUMENT_TITLES[label as DocumentKind] ?? label}»`,
  reform: (label) => `«${label}»`,
  voting_rule_change: (label) => `desde ${formatMonth(label)}`,
  legal_document: (label) => `«${LEGAL_TITLES[label as LegalDocument] ?? label}»`,
  legal_acceptance: (label) => `«${LEGAL_TITLES[label as LegalDocument] ?? label}»`,
  attachment: (label) => `«${label}»`,
  building_service: (label) => `«${label}»`,
};

/**
 * What a hidden field says: a password «cambiada»; the agenda's phones, emails and notes
 * (phase 34) only that they are there, since readers, who do not see the agenda, read the log.
 */
const REDACTED: Record<string, string> = {
  unit_contact: '(oculto)',
  building_service: '(oculto)',
};

export interface ChangeLine {
  readonly field: string;
  readonly text: string;
}

export interface EntryText {
  /** What happened, e.g. "Contraseña temporal generada". */
  readonly title: string;
  /** Who did it, e.g. "Superadmin", "Depto 501" or "Sistema" (a scheduled job). */
  readonly actor: string;
  /** What it was done to, e.g. "Usuario 502". */
  readonly subject: string;
  readonly changes: readonly ChangeLine[];
}

const ACTORS: Partial<Record<AuditLogEntry['actor']['role'], string>> = {
  SUPERADMIN: 'Superadmin',
  SYSTEM: 'Sistema',
};

function actorOf({ role, unit }: AuditLogEntry['actor']): string {
  if (role === 'READER') return unit === null ? 'Solo lectura' : `Solo lectura (Depto ${unit})`;
  return ACTORS[role] ?? `Depto ${unit}`;
}

export function describeEntry(entry: AuditLogEntry): EntryText {
  return {
    title: ACTIONS[entry.action] ?? entry.action,
    actor: actorOf(entry.actor),
    subject: `${ENTITIES[entry.entity] ?? entry.entity} ${(SUBJECTS[entry.entity] ?? String)(entry.entityLabel)}`,
    changes: entry.changes.map((change) => describeChange(entry.entity, change)),
  };
}

function describeChange(entity: string, change: FieldChange): ChangeLine {
  const field = FIELDS[entity]?.[change.field] ?? change.field;
  if ('redacted' in change) return { field, text: REDACTED[entity] ?? 'cambiada' };
  const format = (value: AuditValue) => formatValue(value, VALUES[entity]?.[change.field]);
  // A creation or removal has nothing on one side: show just the value.
  if (change.before === null) return { field, text: format(change.after) };
  if (change.after === null) return { field, text: `${format(change.before)} → —` };
  return { field, text: `${format(change.before)} → ${format(change.after)}` };
}

function formatValue(value: AuditValue, format?: (value: string | number) => string): string {
  if (value === null) return '—';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  return format ? format(value) : String(value);
}
