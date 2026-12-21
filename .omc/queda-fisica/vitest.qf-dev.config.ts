import { defineConfig } from 'vitest/config'
export default defineConfig({
  root: '/home/miyazaki/Documents/personal/adatechnology-game-kit-wt/queda-fisica/packages/game-physics-jolt',
  resolve: { alias: { '@adatechnology/game-characters': '/home/miyazaki/Documents/personal/adatechnology-game-kit-wt/queda-fisica/packages/game-characters/src/index.ts' } },
  test: { environment: 'node', include: ['tests/active-fall*.test.ts', '../../.omc/queda-fisica/*.test.ts'] },
})
