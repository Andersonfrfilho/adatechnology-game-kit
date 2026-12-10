import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { defineConfig } from 'vitest/config'

const PACKAGES = new URL('..', import.meta.url).pathname
type Exported = string | { readonly import?: string; readonly default?: string }

/** The example areas (`examples/*`, outside the workspace) import the kit by name with no node_modules of their own: resolved here as the page build does, to each package's built entry. */
const kitByName = {
  name: 'kit-by-name',
  resolveId(id: string, importer?: string): string | null {
    if (!importer?.includes('/examples/') || !id.startsWith('@adatechnology/')) return null
    const [, name = '', ...rest] = id.split('/')
    const exports = (JSON.parse(readFileSync(join(PACKAGES, name, 'package.json'), 'utf8')) as { exports: Record<string, Exported> }).exports
    const entry = exports[rest.length ? `./${rest.join('/')}` : '.']
    const file = typeof entry === 'string' ? entry : (entry?.import ?? entry?.default)
    return file ? join(PACKAGES, name, file) : null
  },
}

export default defineConfig({
  plugins: [kitByName],
  test: {
    environment: 'happy-dom',
    // a grenade test steps the whole room for seconds of game time: 1.5 s alone, past 5 s on a machine under load, the same on main
    testTimeout: 20000,
    include: ['tests/**/*.test.ts'], setupFiles: ['../../test-support/yield-between-tests.ts', 'tests/support/room-physics.ts'],
  },
})
