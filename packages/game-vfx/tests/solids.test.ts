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

  it('stop the stones a blast throws at the wall: they bounce off its face, and only the hole lets one through', () => {
    // a blast 15 cm in front of the wall throws its stones every way: where each comes out of the wall's back face (z = -0.1) to behind it
    const crossings = (world: VfxWorld): Array<{ x: number; y: number }> => {
      world.explosion('c4', [0.2, 1.4, 0.15])
      const last = new Map<object, { x: number; y: number; z: number }>()
      const crossed: Array<{ x: number; y: number }> = []
      for (let frame = 0; frame < 180; frame++) {
        world.update(1 / 60)
        for (const chunk of world.pools().chunks.items) {
          const from = last.get(chunk) ?? { x: 0.2, y: 1.4, z: 0.15 }
          if (from.z >= -0.1 && chunk.z < -0.1) {
            const t = (from.z + 0.1) / (from.z - chunk.z)
            const y = from.y + (chunk.y - from.y) * t
            if (y < 4) crossed.push({ x: from.x + (chunk.x - from.x) * t, y })
          }
          last.set(chunk, { x: chunk.x, y: chunk.y, z: chunk.z })
        }
      }
      return crossed
    }
    const free = createVfx({ seed: 5, profile: 'high' })
    expect(crossings(free).length, 'without the wall the stones fly behind it').toBeGreaterThan(0)
    const walled = createVfx({ seed: 5, profile: 'high' })
    walled.solid('wall', wall(false))
    expect(crossings(walled)).toEqual([])
    const holed = createVfx({ seed: 5, profile: 'high' })
    holed.solid('wall', wall(true))
    expect(crossings(holed).filter((at) => !(Math.abs(at.x) < 0.5 && at.y > 1 && at.y < 2))).toEqual([])
  })

  it('cut a smoke sprite whose square reaches through the wall at its face: drawn, it shows nothing on the other side (the smoke of a canister in a room)', () => {
    const cutAway = (world: VfxWorld): { against: number; uncut: string[] } => {
      // a canister 40 cm in front of the wall, puffing at it for 3 s: a sprite is drawn as a square about 1.4 sizes across at the default point scale
      let seed = 1
      const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647
      let against = 0
      const uncut: string[] = []
      for (let frame = 0; frame < 240; frame++) {
        if (frame < 180 && frame % 5 === 0) world.spawn('smoke', [0.2, 0.3, 0.4], [(random() - 0.5) * 2, 0.5 + random() * 0.8, -0.5 - random()], { size: 5, life: 3.2 })
        world.update(1 / 60)
        const pool = world.sprites().normal
        for (let i = 0; i < pool.drawCount; i++) {
          if (!(pool.alpha[i]! > 0)) continue
          const y = pool.position[i * 3 + 1]!
          const z = pool.position[i * 3 + 2]!
          // the square's farthest point into the wall
          const deepest = z - pool.size[i]! * 0.7
          if (z < 0.1 || deepest >= -0.1 || y > 4 - pool.size[i]! * 0.7) continue
          against++
          const x = pool.position[i * 3]!
          const cutsIt = [pool.cutA, pool.cutB, pool.cutC].some((c) => c[i * 4]! * x + c[i * 4 + 1]! * y + c[i * 4 + 2]! * deepest < c[i * 4 + 3]!)
          if (!cutsIt) uncut.push(`${frame}: z ${z.toFixed(2)} size ${pool.size[i]!.toFixed(2)}`)
        }
      }
      return { against, uncut }
    }
    const free = createVfx({ seed: 5, profile: 'high' })
    const loose = cutAway(free)
    expect(loose.uncut.length, 'without the wall nothing cuts the smoke').toBe(loose.against)
    const walled = createVfx({ seed: 5, profile: 'high' })
    walled.solid('wall', wall(false))
    const { against, uncut } = cutAway(walled)
    expect(against, 'smoke squares against the wall').toBeGreaterThan(100)
    expect(uncut.length / against, uncut.slice(0, 5).join(', ')).toBeLessThan(0.05)
  })

  it('cut smoke in a doorway at all three faces of its corner (jamb, head, wall), and keep the wall it presses on: nothing shows past the wall', () => {
    // a doorway's corner as a host declares it: the wall's face at x = 0 (the room at x > 0), the head at y = 2.1, the jambs at z = -0.45 and 0.45
    const planes: Array<{ n: [number, number, number]; d: number }> = [
      { n: [1, 0, 0], d: 0 }, { n: [0, -1, 0], d: -2.1 }, { n: [0, 0, 1], d: -0.45 }, { n: [0, 0, -1], d: -0.45 },
    ]
    const corner: VfxSolidQuery = (move, hit) => {
      let best = Infinity
      for (const p of planes) {
        const s0 = p.n[0] * move.x0 + p.n[1] * move.y0 + p.n[2] * move.z0 - p.d
        const s1 = p.n[0] * move.x1 + p.n[1] * move.y1 + p.n[2] * move.z1 - p.d
        if (!(s0 >= 0 && s1 < 0)) continue
        const t = s0 / (s0 - s1)
        if (t >= best) continue
        best = t
        Object.assign(hit, { x: move.x0 + (move.x1 - move.x0) * t, y: move.y0 + (move.y1 - move.y0) * t, z: move.z0 + (move.z1 - move.z0) * t, nx: p.n[0], ny: p.n[1], nz: p.n[2] })
      }
      return best < Infinity
    }
    const world = createVfx({ seed: 3, profile: 'high' })
    world.solid('doorway', corner)
    let seed = 1
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647
    let against = 0
    const through: string[] = []
    for (let frame = 0; frame < 600; frame++) {
      if (frame % 5 === 0) world.spawn('smoke', [0.5, 1.4, 0], [-0.6 - random(), 0.6 + random(), random() - 0.5], { size: 5, life: 3.2 })
      world.update(1 / 60)
      const pool = world.sprites().normal
      for (let i = 0; i < pool.drawCount; i++) {
        if (!(pool.alpha[i]! > 0)) continue
        const x = pool.position[i * 3]!
        if (x > 0.05) continue
        against++
        // the wall's face is one of its cuts: the square stops at it, whatever else (the jambs, the head) it is cut at
        if (![pool.cutA, pool.cutB, pool.cutC].some((c) => c[i * 4] === 1 && c[i * 4 + 3]! > -1)) through.push(`${frame}: ${[...pool.position.slice(i * 3, i * 3 + 3)].map((v) => v.toFixed(3)).join(', ')}`)
      }
    }
    expect(against, 'smoke pressed on the wall in the corner').toBeGreaterThan(1000)
    expect(through, through.slice(0, 5).join('; ')).toEqual([])
  })
})
