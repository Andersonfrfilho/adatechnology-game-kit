import { defineConfig } from 'vitest/config'

// a 2D canvas for the items that paint their textures on one (the house's furniture, the cars, the city): happy-dom has none, and an item that could not spawn would leave the check
export default defineConfig({
  test: { environment: 'happy-dom', include: ['tests/**/*.test.ts'], testTimeout: 600000, setupFiles: ['../../test-support/canvas-2d.ts', '../../test-support/yield-between-tests.ts'] },
})
