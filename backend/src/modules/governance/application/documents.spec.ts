import { beforeEach, describe, expect, it } from 'vitest';
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, LocalDate, Money, UnitNumber } from '../../../shared-kernel/index.js';
import { GetRates } from '../../settings/application/index.js';
import { InMemoryRateSettingsRepository } from '../../settings/application/testing.js';
import { RateSettings } from '../../settings/domain/index.js';
import type { DocumentVersion } from '../domain/index.js';
import {
  DocumentParameters,
  ReadDocumentVersion,
  ReadGoverningDocument,
  RenderGoverningDocument,
  SetInitialVersion,
} from './documents.js';
import { InMemoryDocumentRepository, RecordingDocumentRenderer } from './testing.js';

const admin: Actor = { role: 'SUPERADMIN', userId: 'u-admin' };
const owner401: Actor = { role: 'OWNER', userId: 'u-401', unit: UnitNumber.of(401) };
const reader: Actor = { role: 'READER', userId: 'u-reader', unit: UnitNumber.of(401) };
const agreements = {
  text: '## Cuotas\n- Cada depto paga {{cuota}} al mes.\n- Quien no toma su turno paga {{multa}}.',
  effectiveFrom: LocalDate.parse('2026-08-01'),
  reason: 'Rol de administración 2026-2028',
};

describe('the building’s documents', () => {
  let documents: InMemoryDocumentRepository;
  let unitOfWork: FakeUnitOfWork;
  let audit: RecordingAuditTrail;
  let renderer: RecordingDocumentRenderer;
  let clock: FixedClock;
  let rates: InMemoryRateSettingsRepository;

  beforeEach(() => {
    documents = new InMemoryDocumentRepository();
    unitOfWork = new FakeUnitOfWork();
    audit = new RecordingAuditTrail(unitOfWork);
    renderer = new RecordingDocumentRenderer();
    clock = FixedClock.on('2026-12-01');
    // $700 from August 2026; the assembly raised it to $750 from January 2027.
    rates = new InMemoryRateSettingsRepository(
      RateSettings.startingOn(LocalDate.parse('2026-08-01')).change('maintenanceFee', {
        effectiveFrom: LocalDate.parse('2027-01-01'),
        amount: Money.ofPesos(750),
      }),
    );
  });

  const parameters = () => new DocumentParameters(new GetRates(rates), clock);
  const read = (actor: Actor, kind: 'HOUSE_RULES' | 'AGREEMENTS' = 'AGREEMENTS') =>
    new ReadGoverningDocument(documents, parameters()).execute(actor, kind);
  const setInitial = (actor: Actor, content = agreements) =>
    new SetInitialVersion(documents, unitOfWork, audit, clock).execute(
      actor,
      'AGREEMENTS',
      content,
    );

  it('is transcribed by the superadmin, audited, and read by everyone with its amounts', async () => {
    expect(await read(reader)).toEqual({
      kind: 'AGREEMENTS',
      current: null,
      versions: [],
      canSetInitial: false,
    });
    expect((await read(admin)).canSetInitial).toBe(true);

    await setInitial(admin);

    const view = await read(reader);
    expect(view.current?.version).toMatchObject({
      number: 1,
      origin: 'INITIAL',
      reason: agreements.reason,
    });
    expect(view.current?.parameters).toEqual({
      cuota: Money.ofPesos(700),
      limpieza: Money.ofPesos(270),
      basura: Money.ofPesos(150),
      multa: Money.ofPesos(500),
    });
    expect(view.versions.map(({ version, validUntil }) => [version.number, validUntil])).toEqual([
      [1, null],
    ]);
    expect(audit.actions).toEqual(['DOCUMENT_VERSION_ADDED']);
    expect(audit.entries[0]?.change).toMatchObject({
      entity: 'governing_document',
      entityId: 'AGREEMENTS',
    });
  });

  it('reads with the amounts in force today: a rate changed later shows in the same text', async () => {
    await setInitial(admin);
    clock = FixedClock.on('2027-01-05');

    expect((await read(owner401)).current?.parameters.cuota).toEqual(Money.ofPesos(750));
  });

  it('has every amount empty before the rates are set', async () => {
    await setInitial(admin);
    rates = new InMemoryRateSettingsRepository(null);

    expect(Object.values((await read(owner401)).current?.parameters ?? {})).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('lets the superadmin correct the transcription, with the text before in the audit log', async () => {
    await setInitial(admin);
    await setInitial(admin, { ...agreements, text: '## Cuotas\n- Cada depto paga {{cuota}}.' });

    const view = await read(owner401);
    expect(view.versions).toHaveLength(1);
    expect(view.current?.version.text).toBe('## Cuotas\n- Cada depto paga {{cuota}}.');
    expect(audit.actions).toEqual(['DOCUMENT_VERSION_ADDED', 'DOCUMENT_VERSION_CORRECTED']);
    expect(audit.entries[1]?.change.changes).toEqual([
      { field: 'text', before: agreements.text, after: '## Cuotas\n- Cada depto paga {{cuota}}.' },
    ]);
  });

  it('is transcribed by the superadmin alone: not by the shift administrator nor a reader', async () => {
    await expect(setInitial(owner401)).rejects.toThrow(withCode('SUPERADMIN_ONLY'));
    await expect(setInitial(reader)).rejects.toThrow(withCode('SUPERADMIN_ONLY'));
    expect(documents.versions).toEqual([]);
    expect(audit.entries).toEqual([]);
  });

  it('reads an earlier version with the amounts of its own time', async () => {
    const initial = await setInitial(admin);
    // A reform of phase 27, from March 2027: the first version was in force until February.
    const reform: DocumentVersion = {
      ...initial,
      number: 2,
      effectiveFrom: LocalDate.parse('2027-03-01'),
    };
    documents.versions.push(reform);
    clock = FixedClock.on('2027-03-02');

    const first = await new ReadDocumentVersion(documents, parameters()).execute('AGREEMENTS', 1);

    expect(String(first.validUntil)).toBe('2027-02-28');
    expect(first.parameters.cuota).toEqual(Money.ofPesos(750));
    await expect(
      new ReadDocumentVersion(documents, parameters()).execute('AGREEMENTS', 3),
    ).rejects.toThrow(withCode('DOCUMENT_VERSION_NOT_FOUND'));
    // Its transcription is fixed now.
    await expect(setInitial(admin)).rejects.toThrow(withCode('INITIAL_VERSION_LOCKED'));
  });

  it('prints only the version in force, and nothing before there is one', async () => {
    const print = (kind: 'HOUSE_RULES' | 'AGREEMENTS') =>
      new RenderGoverningDocument(documents, renderer, parameters(), clock).execute(kind);
    await setInitial(admin);

    expect(new TextDecoder().decode(await print('AGREEMENTS'))).toBe('AGREEMENTS');
    expect(renderer.printed[0]).toMatchObject({
      version: { number: 1 },
      validUntil: null,
      parameters: { cuota: Money.ofPesos(700) },
      generatedAt: clock.now(),
    });
    await expect(print('HOUSE_RULES')).rejects.toThrow(withCode('DOCUMENT_NOT_FOUND'));
  });
});
