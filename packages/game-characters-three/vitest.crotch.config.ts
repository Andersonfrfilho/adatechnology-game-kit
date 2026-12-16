import { defineConfig } from 'vitest/config'

/** The measurement runners of the lower trunk (the baseline of its mesh and its timing, spec 027 phase 0): they assert nothing, so they stay outside the package's own run (vitest.config.ts). The guards are in the suite (tests/crotch-guards.test.ts). Run: pnpm test:crotch */
export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['tests/crotch/*.crotch.ts'],
    setupFiles: ['../../test-support/yield-between-tests.ts', 'tests/support/room-physics.ts'],
    testTimeout: 120_000,
  },
})
