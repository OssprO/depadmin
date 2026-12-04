import type { Instant } from '../../../shared-kernel/index.js';

/**
 * The browser and the system a session started on, as people name them («Chrome»,
 * «Android»). Only these two words are kept, never the raw user agent nor the IP address
 * (phase 33): enough to recognize a device, too little to identify a neighbor.
 */
export interface DeviceDescription {
  readonly browser: string | null;
  readonly system: string | null;
}

export const UNKNOWN_DEVICE: DeviceDescription = { browser: null, system: null };

/** First match wins, so the browsers built on Chrome come before it. */
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\b(?:OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\b(?:Chrome|CriOS|Chromium)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
];

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bWindows\b/, 'Windows'],
  [/\bMac OS X\b|\bMacintosh\b/, 'Mac'],
  [/\bLinux\b/, 'Linux'],
];

const first = (userAgent: string, table: readonly (readonly [RegExp, string])[]) =>
  table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;

/** «Chrome» and «Android» from a `User-Agent` header; nulls for what it does not say. */
export function describeDevice(userAgent: string | null | undefined): DeviceDescription {
  if (!userAgent) return UNKNOWN_DEVICE;
  return { browser: first(userAgent, BROWSERS), system: first(userAgent, SYSTEMS) };
}

/**
 * What a session keeps beyond its refresh tokens (phase 33): when it started and on what.
 * Whether it is open, and its last activity, come from its tokens: the head of its chain is
 * unrotated, unrevoked and unexpired, and was issued at its last refresh.
 */
export interface UserSession {
  /** The `sessionId` every refresh token of the sign-in shares. */
  readonly id: string;
  readonly userId: string;
  readonly startedAt: Instant;
  readonly device: DeviceDescription;
}

/** An open session, as its owner sees it. */
export interface OpenSession {
  readonly id: string;
  /** Null for a session started before phase 33 recorded it. */
  readonly startedAt: Instant | null;
  readonly lastActiveAt: Instant;
  readonly device: DeviceDescription;
}
