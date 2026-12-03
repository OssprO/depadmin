import { describe, expect, it } from 'vitest';
import { withCode } from '../../../../test/support/domain-error.js';
import { type Actor, Instant, UnitNumber } from '../../../shared-kernel/index.js';
import {
  acceptancesOf,
  type LegalVersion,
  nextVersion,
  pendingVersions,
} from './legal-document.js';

const at = Instant.ofEpochMillis(Date.UTC(2026, 11, 3, 18));
const superadmin: Actor = { role: 'SUPERADMIN', userId: 'u-admin' };
const owner: Actor = { role: 'OWNER', userId: 'u-401', unit: UnitNumber.of(401) };
const reader: Actor = { role: 'READER', userId: 'u-reader', unit: null };

const version = (document: LegalVersion['document'], number: number, text = `v${number}`) =>
  ({
    document,
    number,
    text,
    summary: 'Cambio',
    publishedAt: at,
    publishedBy: superadmin.userId,
  }) satisfies LegalVersion;

const terms = (number: number) => version('TERMS_OF_USE', number);
const privacy = (number: number) => version('PRIVACY_NOTICE', number);
const accepted = (entries: [LegalVersion['document'], number][] = []) => new Map(entries);

describe('nextVersion', () => {
  it('numbers from 1, and keeps the text trimmed with Unix line ends', () => {
    const first = nextVersion(
      'TERMS_OF_USE',
      null,
      { text: '  ## Uso\r\n- Solo vecinos.  ', summary: ' Primera versión ' },
      superadmin,
      at,
    );
    expect(first).toEqual({
      document: 'TERMS_OF_USE',
      number: 1,
      text: '## Uso\n- Solo vecinos.',
      summary: 'Primera versión',
      publishedAt: at,
      publishedBy: 'u-admin',
    });
    const draft = { text: 'Otro texto', summary: 'Se aclara el uso' };
    expect(nextVersion('TERMS_OF_USE', first, draft, superadmin, at).number).toBe(2);
  });

  it('refuses the same text again, which would ask everyone to accept nothing new', () => {
    const current = terms(3);
    expect(() =>
      nextVersion('TERMS_OF_USE', current, { text: ' v3\n', summary: 'Nada' }, superadmin, at),
    ).toThrow(withCode('LEGAL_TEXT_UNCHANGED'));
  });

  it('refuses parameters, an empty or long text, and an empty or long summary', () => {
    const publish =
      (text: string, summary = 'Cambio') =>
      () =>
        nextVersion('PRIVACY_NOTICE', null, { text, summary }, superadmin, at);
    expect(publish('Escribe a {{correo}}')).toThrow(withCode('LEGAL_TEXT_HAS_PARAMETERS'));
    expect(publish('  ')).toThrow(withCode('LEGAL_TEXT_INVALID'));
    expect(publish('x'.repeat(50_001))).toThrow(withCode('LEGAL_TEXT_INVALID'));
    expect(publish('Texto', ' ')).toThrow(withCode('LEGAL_SUMMARY_INVALID'));
    expect(publish('Texto', 'x'.repeat(301))).toThrow(withCode('LEGAL_SUMMARY_INVALID'));
    expect(publish('x'.repeat(50_000), 'x'.repeat(300))).not.toThrow();
  });
});

describe('pendingVersions', () => {
  it('asks nothing before a document is published', () => {
    expect(pendingVersions(owner, [], accepted())).toEqual([]);
  });

  it('asks an owner or a reader for each version in force not accepted yet, terms first', () => {
    const current = [privacy(2), terms(1)];
    expect(pendingVersions(owner, current, accepted())).toEqual([terms(1), privacy(2)]);
    expect(pendingVersions(reader, current, accepted([['TERMS_OF_USE', 1]]))).toEqual([privacy(2)]);
    // A new version asks again, even having accepted the one before.
    expect(
      pendingVersions(
        owner,
        current,
        accepted([
          ['TERMS_OF_USE', 1],
          ['PRIVACY_NOTICE', 1],
        ]),
      ),
    ).toEqual([privacy(2)]);
    expect(
      pendingVersions(
        owner,
        current,
        accepted([
          ['TERMS_OF_USE', 1],
          ['PRIVACY_NOTICE', 2],
        ]),
      ),
    ).toEqual([]);
  });

  it('never asks the superadmin, who publishes them', () => {
    expect(pendingVersions(superadmin, [terms(1), privacy(1)], accepted())).toEqual([]);
  });
});

describe('acceptancesOf', () => {
  const current = [terms(2), privacy(1)];

  it('accepts what is pending, each version as read', () => {
    const read = [
      { document: 'TERMS_OF_USE', number: 2 },
      { document: 'PRIVACY_NOTICE', number: 1 },
    ] as const;
    expect(acceptancesOf(owner, read, current, accepted([['PRIVACY_NOTICE', 1]]), at)).toEqual([
      { userId: 'u-401', document: 'TERMS_OF_USE', version: 2, acceptedAt: at },
    ]);
  });

  it('refuses a version that is no longer the one in force', () => {
    const read = [
      { document: 'TERMS_OF_USE', number: 1 },
      { document: 'PRIVACY_NOTICE', number: 1 },
    ] as const;
    expect(() => acceptancesOf(owner, read, current, accepted(), at)).toThrow(
      withCode('LEGAL_VERSION_OUTDATED'),
    );
  });

  it('refuses to leave out a pending one, published while the other was read', () => {
    const read = [{ document: 'TERMS_OF_USE', number: 2 }] as const;
    expect(() => acceptancesOf(owner, read, current, accepted(), at)).toThrow(
      withCode('LEGAL_VERSION_OUTDATED'),
    );
  });

  it('refuses a document that has no version yet', () => {
    const read = [{ document: 'PRIVACY_NOTICE', number: 1 }] as const;
    expect(() => acceptancesOf(owner, read, [terms(1)], accepted(), at)).toThrow(
      withCode('LEGAL_VERSION_NOT_FOUND'),
    );
  });

  it('has nothing to add when everything was accepted', () => {
    const read = [{ document: 'TERMS_OF_USE', number: 2 }] as const;
    const all = accepted([
      ['TERMS_OF_USE', 2],
      ['PRIVACY_NOTICE', 1],
    ]);
    expect(acceptancesOf(reader, read, current, all, at)).toEqual([]);
  });

  it('refuses the superadmin', () => {
    expect(() => acceptancesOf(superadmin, [], current, accepted(), at)).toThrow(
      withCode('LEGAL_ACCEPTANCE_NOT_NEEDED'),
    );
  });
});
