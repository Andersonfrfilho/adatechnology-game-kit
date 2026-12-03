import { describe, expect, it } from 'vitest'
import { EVENT_EFFECTS, createVfx } from '../src'
import type { VfxSolidQuery, VfxWorld } from '../src'

/**
 * A host's solid that answers nothing and writes down the pass of every step asked of it, frame by frame. A host may keep what it read of a body for the
 * steps of one pass (a burning car's smoke: 2026-12-03, the car walked its whole tree for each of about 950 steps a frame), so a step asked outside the
 * pass, or a pass that runs over two frames, would answer from a body that moved.
 */
function recorder(): { query: VfxSolidQuery; frames: number[][] } {
  const frames: number[][] = [[]]
  return { query: (_move, _hit, pass) => (frames[frames.length - 1]!.push(pass), false), frames }
}

/** Steps `world` for `count` frames, opening a new list of passes for each. */
function run(world: VfxWorld, frames: number[][], count: number): void {
  for (let frame = 0; frame < count; frame++) {
    world.update(1 / 60)
    frames.push([])
  }
}

/** Every step of one frame carries one pass, never 0, and no two frames share one. */
function expectOnePassAFrame(frames: number[][], what: string): number {
  const seen = new Set<number>()
  let steps = 0
  for (const passes of frames) {
    if (passes.length === 0) continue
    steps += passes.length
    const first = passes[0]!
    expect(first, `${what}: a step asked outside the pass`).toBeGreaterThan(0)
    expect(passes.every((pass) => pass === first), `${what}: two passes in one frame`).toBe(true)
    expect(seen.has(first), `${what}: a pass over two frames`).toBe(false)
    seen.add(first)
  }
  return steps
}

describe('the steps the air takes against the host\'s solids (`VfxSolidQuery`)', () => {
  it('come one pass a frame for every pool: the puffs and sprites of a blast and a fire, and the Workshop\'s of every event effect', () => {
    const world = createVfx({ seed: 9, profile: 'high' })
    const { query, frames } = recorder()
    world.solid('car', query)
    world.explosion('m79_40mm', [0, 0.5, 0])
    world.fire({ point: [0.5, 0, 0], radius: 1, height: 1.2, life: 4 })
    world.spawn('smoke', [0, 0.3, 0.4], [0, 0.6, -0.4], { size: 3, life: 2 })
    for (const effect of EVENT_EFFECTS) world.play(effect.id, [0.2, 0.4, 0.1], { direction: [0, 0, 1] })
    // what was born asked outside an update: no pass, so the host reads the body as it is
    expect(frames.flat().every((pass) => pass === 0)).toBe(true)
    frames.splice(0, frames.length, [])
    run(world, frames, 120)
    // the Workshop's smoke alone: its sprites step after the world's pools, in the same frame
    const workshopOnly = createVfx({ seed: 9, profile: 'high' })
    const alone = recorder()
    workshopOnly.solid('car', alone.query)
    for (const effect of EVENT_EFFECTS) workshopOnly.play(effect.id, [0.2, 0.4, 0.1], { direction: [0, 0, 1] })
    alone.frames.splice(0, alone.frames.length, [])
    run(workshopOnly, alone.frames, 60)
    expect(expectOnePassAFrame(frames, 'everything')).toBeGreaterThan(5000)
    expect(expectOnePassAFrame(alone.frames, 'the Workshop')).toBeGreaterThan(500)
  })
})
