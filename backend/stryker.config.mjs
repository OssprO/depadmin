// Mutation tests of the backend's domain (phase 43): Stryker changes the code (a `<` for a
// `<=`, a condition for `true`…) and runs the unit tests; a mutant the tests do not notice
// shows a gap. Run by hand with `pnpm test:mutation` (it takes a while), not in CI; the
// score is in docs/AUDITORIA-ETAPA-4.md, and `break` fails the run if it drops.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.ts' },
  plugins: ['@stryker-mutator/vitest-runner'],
  coverageAnalysis: 'perTest',
  mutate: [
    'src/shared-kernel/**/*.ts',
    'src/modules/*/domain/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/**/testing.ts',
    '!src/**/index.ts',
  ],
  ignoreStatic: true,
  // Changing a string tests nothing worth keeping: an error's message goes to the logs, and
  // its code, which the app reads, is asserted with `withCode` (phase 43c).
  mutator: { excludedMutations: ['StringLiteral'] },
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: '.stryker-tmp',
  // 88.56% in phase 43a; 95.53% in 43c, without the string mutations and with the edges
  // of settings, governance, history and reminders tested.
  thresholds: { high: 95, low: 90, break: 92 },
  concurrency: 4,
  timeoutMS: 20_000,
};
