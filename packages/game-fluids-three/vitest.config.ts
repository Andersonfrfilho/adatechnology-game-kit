import { defineConfig } from 'vitest/config'

// Without a config this package missed the setup every other package has: vitest only awaits microtasks between tests, so a run of synchronous tests never read the reply to
// the worker's onTaskUpdate and its 60 s RPC timer fired ("Timeout calling onTaskUpdate", every test passing). The rest stays vitest's default.
export default defineConfig({
  test: { setupFiles: ['../../test-support/yield-between-tests.ts'] },
})
