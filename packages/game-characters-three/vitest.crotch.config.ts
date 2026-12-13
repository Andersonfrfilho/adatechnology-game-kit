import { defineConfig } from 'vitest/config'

/** The crotch guards and their baseline (spec 027 phase 0): outside the package's own run (vitest.config.ts) until the new lower trunk wires them in. Run: pnpm test:crotch */
export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['tests/crotch/*.crotch.ts'],
    setupFiles: ['../../test-support/yield-between-tests.ts', 'tests/support/room-physics.ts'],
    testTimeout: 120_000,
  },
})
