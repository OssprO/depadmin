import { beforeEach, describe, expect, it } from 'vitest';
import { FakeUnitOfWork, RecordingAuditTrail } from '../../../../test/support/audit-trail.js';
import { FixedClock } from '../../../../test/support/clock.js';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, UnitNumber } from '../../../shared-kernel/index.js';
import { ListUsers } from '../../identity/application/index.js';
import { InMemoryUserRepository } from '../../identity/application/testing.js';
import { User } from '../../identity/domain/index.js';
import {
  AcceptTerms,
  GetLegalDocument,
  GetLegalVersion,
  GetTermsStatus,
  LegalTermsGate,
  ListLegalAcceptances,
  PublishLegalVersion,
} from './legal.js';
import { InMemoryLegalRepository } from './testing.js';

const superadmin: Actor = { role: 'SUPERADMIN', userId: 'u-admin' };
const owner: Actor = { role: 'OWNER', userId: 'u-401', unit: UnitNumber.of(401) };

function fixture() {
  const legal = new InMemoryLegalRepository();
  const unitOfWork = new FakeUnitOfWork();
  const audit = new RecordingAuditTrail(unitOfWork);
  const clock = FixedClock.on('2026-12-03');
  const users = new InMemoryUserRepository();
  return {
    legal,
    audit,
    clock,
    users,
    publish: new PublishLegalVersion(legal, unitOfWork, audit, clock),
    accept: new AcceptTerms(legal, unitOfWork, audit, clock),
    status: new GetTermsStatus(legal),
    gate: new LegalTermsGate(legal),
    document: new GetLegalDocument(legal),
    version: new GetLegalVersion(legal),
    acceptances: new ListLegalAcceptances(legal, new ListUsers(users)),
  };
}

describe('the legal documents', () => {
  let fx: ReturnType<typeof fixture>;
  beforeEach(() => {
    fx = fixture();
  });

  const publishBoth = async () => {
    await fx.publish.execute(superadmin, 'TERMS_OF_USE', {
      text: 'Términos 1',
      summary: 'Primera',
    });
    await fx.publish.execute(superadmin, 'PRIVACY_NOTICE', { text: 'Aviso 1', summary: 'Primera' });
  };
  const readBoth = (terms = 1, privacy = 1) => [
    { document: 'TERMS_OF_USE', number: terms } as const,
    { document: 'PRIVACY_NOTICE', number: privacy } as const,
  ];

  it('are published only by the superadmin, one version after another, audited', async () => {
    await expect(
      fx.publish.execute(owner, 'TERMS_OF_USE', { text: 'Texto', summary: 'Primera' }),
    ).rejects.toThrow(withCode('SUPERADMIN_ONLY'));

    await publishBoth();
    const second = await fx.publish.execute(superadmin, 'TERMS_OF_USE', {
      text: 'Términos 2',
      summary: 'Se aclara el uso',
    });

    expect(second).toMatchObject({
      number: 2,
      publishedBy: 'u-admin',
      summary: 'Se aclara el uso',
    });
    expect(fx.legal.locks).toBe(3);
    expect(fx.audit.actions).toEqual([
      'LEGAL_VERSION_PUBLISHED',
      'LEGAL_VERSION_PUBLISHED',
      'LEGAL_VERSION_PUBLISHED',
    ]);
    expect(fx.audit.entries[2]?.change).toMatchObject({
      entity: 'legal_document',
      entityId: 'TERMS_OF_USE',
      changes: [
        { field: 'version', before: null, after: 2 },
        { field: 'summary', before: null, after: 'Se aclara el uso' },
        { field: 'text', before: null, after: 'Términos 2' },
      ],
    });
  });

  it('are read by anyone, the one in force first', async () => {
    expect(await fx.document.execute('TERMS_OF_USE')).toEqual({
      document: 'TERMS_OF_USE',
      current: null,
      versions: [],
    });
    await publishBoth();
    await fx.publish.execute(superadmin, 'TERMS_OF_USE', { text: 'Términos 2', summary: 'Dos' });

    const terms = await fx.document.execute('TERMS_OF_USE');
    expect(terms.current?.text).toBe('Términos 2');
    expect(terms.versions.map((version) => version.number)).toEqual([2, 1]);
    expect((await fx.version.execute('TERMS_OF_USE', 1)).text).toBe('Términos 1');
    await expect(fx.version.execute('PRIVACY_NOTICE', 2)).rejects.toThrow(
      withCode('LEGAL_VERSION_NOT_FOUND'),
    );
  });

  it('ask nothing until published, and never ask the superadmin', async () => {
    expect(await fx.gate.mustAccept(owner)).toBe(false);
    await publishBoth();
    expect(await fx.gate.mustAccept(owner)).toBe(true);
    expect(await fx.gate.mustAccept(superadmin)).toBe(false);
    expect(await fx.status.execute(superadmin)).toEqual([]);
  });

  it('are accepted once read, each acceptance audited, and asked again for a new version', async () => {
    await publishBoth();
    const first = await fx.status.execute(owner);
    expect(first.map(({ current, accepted }) => [current.document, accepted])).toEqual([
      ['TERMS_OF_USE', null],
      ['PRIVACY_NOTICE', null],
    ]);

    await fx.accept.execute(owner, readBoth());
    expect(await fx.gate.mustAccept(owner)).toBe(false);
    expect(fx.audit.entries.slice(-2).map(({ actor, change }) => [actor, change])).toEqual([
      [
        owner,
        expect.objectContaining({
          action: 'LEGAL_VERSION_ACCEPTED',
          entity: 'legal_acceptance',
          entityId: 'u-401',
          entityLabel: 'TERMS_OF_USE',
        }),
      ],
      [owner, expect.objectContaining({ entityLabel: 'PRIVACY_NOTICE' })],
    ]);

    await fx.publish.execute(superadmin, 'PRIVACY_NOTICE', { text: 'Aviso 2', summary: 'Dos' });
    expect(await fx.gate.mustAccept(owner)).toBe(true);
    const again = await fx.status.execute(owner);
    expect(again).toHaveLength(1);
    expect(again[0]?.current.text).toBe('Aviso 2');
    expect(again[0]?.accepted?.text).toBe('Aviso 1');

    await fx.accept.execute(owner, [{ document: 'PRIVACY_NOTICE', number: 2 }]);
    expect(fx.legal.acceptances.map((a) => `${a.document} ${a.version}`)).toEqual([
      'TERMS_OF_USE 1',
      'PRIVACY_NOTICE 1',
      'PRIVACY_NOTICE 2',
    ]);
  });

  it('refuse an acceptance of a version replaced while it was read, and record nothing', async () => {
    await publishBoth();
    await fx.publish.execute(superadmin, 'TERMS_OF_USE', { text: 'Términos 2', summary: 'Dos' });
    const before = fx.audit.entries.length;

    await expect(fx.accept.execute(owner, readBoth(1, 1))).rejects.toThrow(
      withCode('LEGAL_VERSION_OUTDATED'),
    );
    expect(fx.legal.acceptances).toEqual([]);
    expect(fx.audit.entries).toHaveLength(before);
  });

  it('show the superadmin who accepted which version', async () => {
    await fx.users.save(User.createSuperadmin('u-admin', 'admin', 'hash'));
    await fx.users.save(User.createOwner('u-401', UnitNumber.of(401)));
    await fx.users.save(User.createOwner('u-402', UnitNumber.of(402)));
    await publishBoth();
    await fx.accept.execute(owner, readBoth());
    await fx.publish.execute(superadmin, 'TERMS_OF_USE', { text: 'Términos 2', summary: 'Dos' });

    await expect(fx.acceptances.execute(owner)).rejects.toThrow(withCode('SUPERADMIN_ONLY'));
    const { current, accounts } = await fx.acceptances.execute(superadmin);
    expect(current.map((version) => `${version.document} ${version.number}`)).toEqual([
      'TERMS_OF_USE 2',
      'PRIVACY_NOTICE 1',
    ]);
    expect(
      accounts.map(({ user, accepted }) => [
        user.username,
        accepted.get('TERMS_OF_USE')?.version ?? null,
        accepted.get('PRIVACY_NOTICE')?.version ?? null,
      ]),
    ).toEqual([
      ['401', 1, 1],
      ['402', null, null],
    ]);
  });
});
