import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { passWithNoTests: true, include: ['tests/**/*.test.ts'], setupFiles: ['../../test-support/yield-between-tests.ts'], testTimeout: 60000 },
})
