import type { AuditLogEntry } from '@depadmin/shared';
import { PALETTES } from '@depadmin/shared';
import { describe, expect, it } from 'vitest';
import { auditFiltersFrom, auditLogSearchParams, withFilter } from './filters';
import { describeEntry } from './labels';

const entry = (overrides: Partial<AuditLogEntry> = {}): AuditLogEntry => ({
  id: '1',
  occurredAt: '2026-10-13T18:00:00.000Z',
  actor: { role: 'SUPERADMIN', unit: null },
  action: 'USER_PASSWORD_RESET',
  entity: 'user',
  entityId: 'u-502',
  entityLabel: '502',
  changes: [
    { field: 'password', redacted: true },
    { field: 'mustChangePassword', before: false, after: true },
  ],
  ...overrides,
});

describe('describeEntry', () => {
  it('tells who did what to which record, in Spanish', () => {
    expect(describeEntry(entry())).toEqual({
      title: 'Contraseña temporal generada',
      actor: 'Superadmin',
      subject: 'Usuario 502',
      changes: [
        { field: 'Contraseña', text: 'cambiada' },
        { field: 'Debe cambiar la contraseña', text: 'No → Sí' },
      ],
    });
    expect(describeEntry(entry({ actor: { role: 'OWNER', unit: 501 } })).actor).toBe('Depto 501');
    expect(describeEntry(entry({ actor: { role: 'SYSTEM', unit: null } })).actor).toBe('Sistema');
  });

  it('describes a change to the agenda without its phone or email (phase 34)', () => {
    expect(
      describeEntry(
        entry({
          actor: { role: 'OWNER', unit: 401 },
          action: 'UNIT_CONTACT_ADDED',
          entity: 'unit_contact',
          entityLabel: '302 · Ana Pérez',
          changes: [
            { field: 'name', before: null, after: 'Ana Pérez' },
            { field: 'phone', redacted: true },
            { field: 'email', redacted: true },
          ],
        }),
      ),
    ).toEqual({
      title: 'Contacto agregado',
      actor: 'Depto 401',
      subject: 'Contacto del depto 302 · Ana Pérez',
      changes: [
        { field: 'Nombre', text: 'Ana Pérez' },
        { field: 'Teléfono', text: '(oculto)' },
        { field: 'Correo', text: '(oculto)' },
      ],
    });
    expect(
      describeEntry(
        entry({ action: 'SERVICE_REMOVED', entity: 'building_service', entityLabel: 'Gas' }),
      ).subject,
    ).toBe('Servicio «Gas»');
  });

  it('describes a month closing with its frozen figures', () => {
    const text = describeEntry(
      entry({
        action: 'MONTH_CLOSED',
        entity: 'monthly_report',
        entityLabel: '2026-09',
        changes: [
          { field: 'status', before: 'OPEN', after: 'CLOSED' },
          { field: 'closingBalance', before: null, after: 640000 },
        ],
      }),
    );
    expect(text).toMatchObject({ title: 'Mes cerrado', subject: 'Mes 2026-09' });
    expect(text.changes).toEqual([
      { field: 'Estado', text: 'Abierto → Cerrado' },
      { field: 'Saldo final', text: '$6,400.00' },
    ]);
  });

  it('describes an opening balance in words', () => {
    const text = describeEntry(
      entry({
        action: 'OPENING_BALANCE_SET',
        entity: 'opening_balance',
        entityLabel: '301',
        changes: [
          {
            field: 'debts',
            before: null,
            after: '2025-08 MAINTENANCE_FEE 60000, 2026-07 SHIFT_SKIP_PENALTY 50000',
          },
          { field: 'credit', before: 70000, after: null },
        ],
      }),
    );
    expect(text).toMatchObject({ title: 'Carga inicial', subject: 'Saldo inicial del depto 301' });
    expect(text.changes).toEqual([
      { field: 'Adeudos', text: 'ago 2025 cuota $600.00; jul 2026 multa $500.00' },
      { field: 'Adelanto', text: '$700.00 → —' },
    ]);
  });

  it('describes a rate change with the agreement behind it', () => {
    const text = describeEntry(
      entry({
        actor: { role: 'OWNER', unit: 502 },
        action: 'RATE_CHANGE_SCHEDULED',
        entity: 'rate_change',
        entityId: 'maintenanceFee:2027-01-01',
        entityLabel: '2027-01',
        changes: [
          { field: 'rate', before: null, after: 'maintenanceFee' },
          { field: 'effectiveFrom', before: null, after: '2027-01-01' },
          { field: 'amount', before: null, after: 80000 },
          { field: 'agreedOn', before: null, after: '2026-11-10' },
          { field: 'agreement', before: null, after: 'Asamblea de noviembre' },
        ],
      }),
    );

    expect(text.title).toBe('Cambio de tarifa');
    expect(text.subject).toBe('Tarifa desde enero 2027');
    expect(text.changes).toEqual([
      { field: 'Tarifa', text: 'Cuota de mantenimiento' },
      { field: 'Desde', text: 'enero 2027' },
      { field: 'Importe', text: '$800.00' },
      { field: 'Fecha del acuerdo', text: '10 de noviembre de 2026' },
      { field: 'Acuerdo', text: 'Asamblea de noviembre' },
    ]);
  });

  it('shows codes it does not know as they are', () => {
    const text = describeEntry(
      entry({
        action: 'SOMETHING_NEW',
        entity: 'gadget',
        changes: [{ field: 'size', before: null, after: 3 }],
      }),
    );

    expect(text).toMatchObject({ title: 'SOMETHING_NEW', subject: 'gadget 502' });
    expect(text.changes).toEqual([{ field: 'size', text: '3' }]);
  });
});

describe('the values of each entity (phase 43)', () => {
  /** The text of one field written for the first time. */
  const valueOf = (entity: string, field: string, value: string | number) =>
    describeEntry(entry({ entity, changes: [{ field, before: null, after: value }] })).changes[0]
      ?.text;

  it.each([
    ['user', 'role', 'READER', 'Solo lectura'],
    ['user', 'expiresOn', '2027-01-31', /31 de enero de 2027/],
    ['session', 'startedAt', '2026-10-13T18:00:00.000Z', /martes.*, 12:00/],
    [
      'unit',
      'inactivePeriods',
      '2026-10..2026-11, 2027-03..',
      'octubre 2026 a noviembre 2026; desde marzo 2027',
    ],
    ['shift_delegation', 'months', '2026-10..2026-10', 'octubre 2026'],
    ['shift_delegation', 'reason', 'INACTIVE_UNIT', 'Depto inactivo'],
    ['charge', 'month', '2026-10', 'octubre 2026'],
    ['charge', 'type', 'SHIFT_SKIP_PENALTY', 'Multa por no tomar turno'],
    ['charge', 'type', 'SOMETHING_NEW', 'SOMETHING_NEW'],
    ['charge', 'amount', 50000, '$500.00'],
    ['cash_movement', 'date', '2026-10-13', /martes.*13/],
    ['cash_movement', 'category', 'GARBAGE', 'Basura'],
    ['cash_movement', 'week', '2026-10-12', /12.*18 oct/],
    ['cash_movement', 'paymentMethod', 'TRANSFER', 'Transferencia'],
    ['monthly_report', 'status', 'CLOSED', 'Cerrado'],
    ['reporting_start', 'month', '2022-05', 'mayo 2022'],
    ['opening_balance', 'credit', 120000, '$1,200.00'],
    ['rate_change', 'rate', 'maintenanceFee', 'Cuota de mantenimiento'],
    ['rate_change', 'effectiveFrom', '2027-01-01', 'enero 2027'],
    ['rate_change', 'agreedOn', '2026-11-10', /10 de noviembre de 2026/],
    ['notice', 'expiresOn', '2026-12-24', /24 de diciembre de 2026/],
    ['palette_schedule', 'from', '2026-12-01', /1 de diciembre de 2026/],
    ['governing_document', 'effectiveFrom', '2026-09-01', /1 de septiembre de 2026/],
    ['reform', 'document', 'HOUSE_RULES', 'Reglamento interno'],
    ['reform', 'status', 'VOTING', 'En votación'],
    ['reform', 'closesOn', '2026-12-20', /20 de diciembre de 2026/],
    ['reform', 'parameter', 'votingMajority', 'Mayoría para aprobar'],
    ['reform', 'appliesFrom', '2027-02', 'febrero 2027'],
    ['reform', 'appliedFrom', '2027-03', 'marzo 2027'],
    ['legal_document', 'text', 'Hola\n   mundo', '«Hola mundo» (13 caracteres)'],
    ['legal_acceptance', 'document', 'PRIVACY_NOTICE', 'Aviso de privacidad'],
    ['temporary_delegation', 'startsOn', '2026-12-10', /10 de diciembre de 2026/],
    ['temporary_delegation', 'status', 'ACCEPTED', 'Aceptada'],
    ['temporary_delegation', 'endedBy', 'DELEGATE', 'Quien cubre'],
    ['voting_rule_change', 'rule', 'votingDays', 'Plazo para votar'],
    ['voting_rule_change', 'effectiveFrom', '2027-01-01', 'enero 2027'],
    ['attachment', 'mediaType', 'application/pdf', 'PDF'],
    ['attachment', 'mediaType', 'image/jpeg', 'Foto'],
    ['attachment', 'size', 204800, '200 KB'],
    ['unit_contact', 'name', 'Ana Pérez', 'Ana Pérez'],
  ] as const)('%s.%s %j', (entity, field, value, expected) => {
    const text = valueOf(entity, field, value);
    if (typeof expected === 'string') expect(text).toBe(expected);
    else expect(text).toMatch(expected);
  });

  it('shows a long text by its start and its length', () => {
    const text = valueOf('reform', 'text', `${'a'.repeat(100)}`);
    expect(text).toBe(`«${'a'.repeat(80)}…» (100 caracteres)`);
  });

  it('names a palette, or its code when the app no longer knows it', () => {
    expect(valueOf('palette_schedule', 'palette', 'navidad')).toBe(PALETTES.navidad.name);
    expect(valueOf('palette_schedule', 'palette', 'retired')).toBe('retired');
  });

  it('writes what was removed, and what a reader did', () => {
    const removed = describeEntry(
      entry({ entity: 'notice', changes: [{ field: 'withdrawn', before: false, after: null }] }),
    );
    expect(removed.changes).toEqual([{ field: 'Retirado', text: 'No → —' }]);
    expect(describeEntry(entry({ actor: { role: 'READER', unit: 302 } })).actor).toBe(
      'Solo lectura (Depto 302)',
    );
    expect(describeEntry(entry({ actor: { role: 'READER', unit: null } })).actor).toBe(
      'Solo lectura',
    );
  });

  it.each([
    ['rate_change', '2027-01', 'Tarifa desde enero 2027'],
    ['voting_rule_change', '2027-02', 'Regla de votación desde febrero 2027'],
    ['notice', 'Corte de agua', 'Aviso «Corte de agua»'],
    ['governing_document', 'AGREEMENTS', 'Documento «Ley de acuerdos»'],
    ['legal_document', 'TERMS_OF_USE', 'Términos y privacidad «Términos de uso»'],
    ['legal_acceptance', 'PRIVACY_NOTICE', 'Aceptación «Aviso de privacidad»'],
    ['attachment', 'ticket.jpg', 'Comprobante «ticket.jpg»'],
    ['reform', 'Cuota a $800', 'Reforma «Cuota a $800»'],
    ['palette_schedule', 'Navidad', 'Paleta «Navidad»'],
    ['building_service', 'Gas', 'Servicio «Gas»'],
    ['something_new', 'x', 'something_new x'],
  ])('names a %s by its label', (entity, entityLabel, subject) => {
    expect(describeEntry(entry({ entity, entityLabel, changes: [] })).subject).toBe(subject);
  });
});

describe('audit filters', () => {
  it('keeps only known filters from the URL', () => {
    expect(auditFiltersFrom({ entity: 'user', actor: 501 })).toEqual({
      entity: 'user',
      actor: 501,
    });
    expect(auditFiltersFrom({ actor: 'superadmin' })).toEqual({ actor: 'superadmin' });
    expect(auditFiltersFrom({ actor: 'system' })).toEqual({ actor: 'system' });
    expect(auditFiltersFrom({ entity: 'toString', actor: 999, other: 'x' })).toEqual({});
    expect(auditFiltersFrom({ actor: '501' })).toEqual({});
  });

  it('sets and clears one filter at a time', () => {
    const filters = withFilter({ entity: 'user' }, 'actor', 501);

    expect(filters).toEqual({ entity: 'user', actor: 501 });
    expect(withFilter(filters, 'entity', undefined)).toEqual({ actor: 501 });
  });

  it('builds the API query string', () => {
    expect(auditLogSearchParams({}).toString()).toBe('');
    expect(auditLogSearchParams({ entity: 'user', actor: 'superadmin' }, '42').toString()).toBe(
      'entity=user&actor=superadmin&before=42',
    );
  });
});
