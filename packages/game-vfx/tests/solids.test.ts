import { describe, expect, it } from 'vitest'
import { PUFF_REACH, createVfx } from '../src'
import type { VfxSolidQuery, VfxWorld } from '../src'

/** A wall 20 cm thick across z = 0 (x within 5 m, up to 4 m), with a hole 1 m wide from 1 m to 2 m up when `hole`. */
function wall(hole: boolean): VfxSolidQuery {
  const open = (x: number, y: number): boolean => hole && Math.abs(x) < 0.5 && y > 1 && y < 2
  return (move, hit) => {
    const { x0, y0, z0, x1, y1, z1 } = move
    if (z1 === z0) return false
    const side = Math.sign(z0 - z1)
    // the faces the step crosses, the one it meets first first: a hole lets it through only if it is open on both
    for (const face of [0.1 * side, -0.1 * side]) {
      const t = (face - z0) / (z1 - z0)
      if (t < 0 || t > 1) continue
      const x = x0 + (x1 - x0) * t
      const y = y0 + (y1 - y0) * t
      if (Math.abs(x) > 5 || y < 0 || y > 4 || open(x, y)) continue
      Object.assign(hit, { x, y, z: face, nx: 0, ny: 0, nz: side })
      return true
    }
    return false
  }
}

interface Step {
  readonly z0: number
  readonly z1: number
  readonly x: number
  readonly y: number
}

/** Every step of every puff (with where it crosses the front face) of a blast 15 cm in front of the wall, 4 s long. */
function blastSteps(world: VfxWorld): Step[] {
  world.explosion('m79_40mm', [0.2, 1.4, 0.15])
  const last = new Map<object, { x: number; y: number; z: number; t: number }>()
  const steps: Step[] = []
  for (let frame = 0; frame < 240; frame++) {
    world.update(1 / 60)
    for (const puff of world.pools().puffs.items) {
      const before = last.get(puff)
      const from = before && before.t <= puff.t ? before : { x: 0.2, y: 1.4, z: 0.15 }
      const t = (0.1 - from.z) / (puff.z - from.z)
      steps.push({ z0: from.z, z1: puff.z, x: from.x + (puff.x - from.x) * t, y: from.y + (puff.y - from.y) * t })
      last.set(puff, { x: puff.x, y: puff.y, z: puff.z, t: puff.t })
    }
  }
  return steps
}

const crossing = (step: Step): boolean => step.z0 >= 0.1 && step.z1 < -0.1 && step.y < 4

describe('the solids a host declares (`VfxWorld.solid`)', () => {
  it('keep the smoke and dust of a blast on its side of a whole wall: what is born or blown across it stays in front', () => {
    const free = createVfx({ seed: 5, profile: 'high' })
    expect(blastSteps(free).filter(crossing).length, 'without the wall the smoke goes behind it').toBeGreaterThan(0)
    const walled = createVfx({ seed: 5, profile: 'high' })
    walled.solid('wall', wall(false))
    expect(blastSteps(walled).filter(crossing)).toEqual([])
  })

  it('let it through the hole and nowhere else', () => {
    const world = createVfx({ seed: 5, profile: 'high' })
    world.solid('wall', wall(true))
    const across = blastSteps(world).filter(crossing)
    expect(across.length, 'smoke through the hole').toBeGreaterThan(0)
    expect(across.filter((s) => !(Math.abs(s.x) < 0.5 && s.y > 1 && s.y < 2))).toEqual([])
  })

  it('end with `null`: the smoke crosses again', () => {
    const world = createVfx({ seed: 5, profile: 'high' })
    world.solid('wall', wall(false))
    world.solid('wall', null)
    expect(world.enclosures().empty).toBe(true)
    expect(blastSteps(world).filter(crossing).length).toBeGreaterThan(0)
  })

  it('cut a ball of smoke whose edge reaches through the wall at its face: drawn, it flattens on the wall and shows nothing on the other side', () => {
    const world = createVfx({ seed: 5, profile: 'high' })
    world.solid('wall', wall(false))
    world.explosion('m79_40mm', [0.2, 1.4, 0.15])
    let against = 0
    const uncut: string[] = []
    for (let frame = 0; frame < 180; frame++) {
      world.update(1 / 60)
      for (const puff of world.pools().puffs.items) {
        if (puff.kind === 2 || puff.kind === 4 || puff.z < 0.1 || puff.z - puff.size * PUFF_REACH >= -0.1 || puff.y > 4) continue
        against++
        const deepest = puff.z - puff.size * PUFF_REACH
        if (puff.cuts.every((cut) => !cut.on || cut.nz * deepest + cut.nx * puff.x + cut.ny * puff.y >= cut.d)) uncut.push(`${frame}: ${puff.z.toFixed(2)}`)
      }
    }
    expect(against, 'balls of smoke against the wall').toBeGreaterThan(100)
    expect(uncut.length / against, uncut.slice(0, 5).join(', ')).toBeLessThan(0.1)
  })
})
