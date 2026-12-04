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
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  tempDirName: '.stryker-tmp',
  // Measured at 88.56% when the floor was set (phase 43).
  thresholds: { high: 90, low: 80, break: 85 },
  concurrency: 4,
  timeoutMS: 20_000,
};
