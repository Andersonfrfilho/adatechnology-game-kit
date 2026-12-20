import { defineConfig } from 'tsup'

export default defineConfig({ entry: { index: 'src/index.ts', stretch: 'src/street-stretch.ts' }, format: ['esm'], dts: true, splitting: false, sourcemap: true, clean: false, target: 'es2020' })
