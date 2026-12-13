import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

import { applyStencil, unpackStencil } from '@adatechnology/game-shapes'
import { describe, expect, it } from 'vitest'

import { cageFaces } from '../src/mannequin/pelvis-topology'
import { PELVIS_STENCILS } from '../src/mannequin/pelvis-stencils.generated'

// vitest runs from the package's folder
const script = resolve(process.cwd(), 'scripts/gen-pelvis-stencils.ts')

describe('the lower trunk\'s subdivision stencils (generated at build time, read at run time)', () => {
  it('are exactly what scripts/gen-pelvis-stencils.ts writes (no drift between the cage and the committed data)', () => {
    expect(() => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', script, '--check'], { stdio: 'pipe' })).not.toThrow()
  })

  it.each(Object.keys(PELVIS_STENCILS))('for the cage "%s": rows of weights that sum to 1, two levels that chain, and grids that name every vertex of the last level', (key) => {
    const [rowsT, rowsL] = key.split('x').map(Number) as [number, number]
    const data = PELVIS_STENCILS[key]!
    const { count } = cageFaces(rowsT, rowsL)
    const [first, second] = data.levels.map(unpackStencil) as [ReturnType<typeof unpackStencil>, ReturnType<typeof unpackStencil>]
    for (const stencil of [first, second]) {
      for (let r = 0; r < stencil.count; r++) {
        let sum = 0
        for (let i = stencil.offsets[r]!; i < stencil.offsets[r + 1]!; i++) sum += stencil.weights[i]!
        expect(sum).toBeCloseTo(1, 12)
      }
    }
    expect(Math.max(...first.sources)).toBeLessThan(count)
    expect(Math.max(...second.sources)).toBeLessThan(first.count)
    // a flat cage stays flat: subdividing the cage's own x coordinates twice gives vertices inside their range
    const x = Float64Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? Math.sin(i) : 0))
    const fine = applyStencil(second, applyStencil(first, x))
    for (const row of [...data.trunk, ...data.thighs.flat()]) for (const v of row) expect(v).toBeLessThan(second.count)
    expect(Math.max(...fine)).toBeLessThanOrEqual(1)
  })
})
