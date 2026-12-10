// Which version of the app a manual describes, and the day it was printed.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { newestVersion, nextVersion, tagOf } from '../../release/src/next-version.ts';
import type { Edition } from './book.ts';

const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url));

const git = (...args: string[]) =>
  execFileSync('git', args, {
    cwd: REPOSITORY,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });

/**
 * The version this commit will be released as (ADR-0027): the newest release plus what the
 * commits since it ask for. Releases are tagged on main, which develop never merges back,
 * so the newest tag counts whether or not it is an ancestor of this commit; the commits
 * since it are those it does not have. «dev» without the tags (a shallow clone).
 */
export function appVersion(): string {
  try {
    const latest = newestVersion(git('tag', '--list', 'v*').split('\n').filter(Boolean));
    if (!latest) return 'dev';
    const messages = git('log', '--no-merges', '--format=%B%x1e', `${tagOf(latest)}..HEAD`)
      .split('\x1e')
      .map((message) => message.trim())
      .filter(Boolean);
    return nextVersion(latest, messages);
  } catch {
    return 'dev';
  }
}

/** «9 de diciembre de 2026», in the building's time zone. */
export function spanishDate(instant: Date): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(instant);
}

export function editionOf(instant: Date, version = appVersion()): Edition {
  return { version, date: spanishDate(instant) };
}
