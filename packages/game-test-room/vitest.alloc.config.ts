import { defineConfig } from 'vitest/config'

// The allocation budget (tests/alloc/*.alloc.ts, CLAUDE.md §15 "sem alocação por quadro"): one fork with a young generation large enough that a frame of the room
// rarely meets a collection, and `gc` exposed so each measure starts from a collected heap. Apart from the unit tests, whose pool these flags would slow.
export default defineConfig({
  test: {
    environment: 'happy-dom',
    testTimeout: 120000,
    include: ['tests/alloc/**/*.alloc.ts'],
    setupFiles: ['tests/support/room-physics.ts'],
    pool: 'forks',
    poolOptions: { forks: { singleFork: true, execArgv: ['--expose-gc', '--max-semi-space-size=64'] } },
  },
})
