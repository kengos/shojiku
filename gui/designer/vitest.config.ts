import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // jsdom for the component tests; the real-engine integration test opts into
    // the node environment with a `@vitest-environment node` docblock.
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    // A snapshot file that is missing or stale fails. Only `-u`
    // (`make gui:entry-table`) writes one.
    update: 'none',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // types.ts is type-only (erased at build); test files are not coverage
      // targets themselves. The Designer source imports designer-core source
      // files through the pnpm workspace; the designer-core test suite
      // (gui/designer-core/vitest.config.ts) enforces 100% coverage for them.
      // `include` matches only gui/designer/src/, so this coverage report
      // does not list the designer-core source files.
      // src/testkit/ is the shared Designer-suite substrate (fixtures +
      // mount harness) — test-only code, no more a coverage target than the
      // test files that import it.
      exclude: ['src/engine/types.ts', 'src/**/*.test.{ts,tsx}', 'src/testkit/**'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
      reporter: ['text', 'lcov'],
    },
  },
});
