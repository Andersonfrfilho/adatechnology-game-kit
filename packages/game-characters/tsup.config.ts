import { defineConfig } from 'tsup'

// ESM + d.ts for bundlers (@adatechnology/game-contracts stays external), with the worker's kinds on an entry of their own (dist/worker-kinds.js), and an IIFE (dist/index.global.js) exposing the `GameCharacters` global with
// the contracts bundled in, so a plain-script page needs only this file.
export default defineConfig([
  {
    entry: ['src/index.ts', 'src/worker-kinds.ts'],
    format: ['esm'],
    // one copy of each module for both entries (the skeleton's caches are per module)
    splitting: true,
    sourcemap: true,
    clean: false,
    target: 'es2020',
    external: ['three'],
  },
  // the declarations one entry at a time: a chunk shared by the two turns the `skeleton` namespace's types into values
  { entry: ['src/index.ts'], format: ['esm'], dts: { only: true }, clean: false },
  { entry: ['src/worker-kinds.ts'], format: ['esm'], dts: { only: true }, clean: false },
  {
    entry: ['src/index.ts'],
    format: ['iife'],
    globalName: 'GameCharacters',
    sourcemap: true,
    target: 'es2020',
    external: ['three'],
    noExternal: [/^@adatechnology\//],
  },
])
