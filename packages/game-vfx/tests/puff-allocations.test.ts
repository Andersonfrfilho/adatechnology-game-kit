import { createHash } from 'node:crypto'
import { Session } from 'node:inspector/promises'

import { describe, expect, it } from 'vitest'

import { Enclosures, LOD_LAB, createVfx } from '../src'
import type { VfxSolidQuery, VfxWorld } from '../src'

/** What moves the smoke each frame: the puffs' update and the walls of the shut spaces it goes round. */
const PUFF_STEP = new Set(['updatePuffs', 'moveFree', 'moveOnRing', 'confine', 'confineMove', 'slideInto'])
/** ...and, with a host's solids declared (`VfxWorld.solid`), the solids' step and the cuts of the balls at the walls within their reach. */
const SOLID_STEP = new Set([...PUFF_STEP, 'confineSpaces', 'stop', 'lookForWalls', 'dropPassed', 'keep', 'cutAt', 'cutFrom', 'cutFor', 'cutAtFace', 'isFartherFrom', 'isBehind', 'sameWall', 'backward', 'along', 'probe', 'wallStep'])
const EXPLOSIVES = ['m67', 'c4', 'molotov', 'pipe_bomb', 'dynamite', 'at4_84mm']
const FRAMES = 600

interface ProfileNode {
  readonly callFrame: { readonly functionName: string }
  readonly selfSize: number
  readonly children?: readonly ProfileNode[]
}

const stepBytes = (node: ProfileNode, step: ReadonlySet<string> = PUFF_STEP): number =>
  (step.has(node.callFrame.functionName) ? node.selfSize : 0) + (node.children ?? []).reduce((sum, child) => sum + stepBytes(child, step), 0)

/**
 * Four walls 20 cm thick round the blasts (a square room, 10 m across, 3 m high) as a host declares them, answering without allocating as a host's world must: the
 * smoke stops at them and is cut at their faces.
 */
const wallStep: VfxSolidQuery = function wallStep(move, hit) {
  let best = Infinity
  for (let wall = 0; wall < 4; wall++) {
    const axisIsX = wall < 2
    const face = (wall % 2 === 0 ? 1 : -1) * 5
    const from = axisIsX ? move.x0 : move.z0
    const to = axisIsX ? move.x1 : move.z1
    // the face looking into the room: a step from inside that reaches it
    const inside = face > 0 ? from < face && to >= face : from > face && to <= face
    if (!inside) continue
    const t = (face - from) / (to - from)
    const y = move.y0 + (move.y1 - move.y0) * t
    if (t >= best || y < 0 || y > 3) continue
    best = t
    hit.x = move.x0 + (move.x1 - move.x0) * t
    hit.y = y
    hit.z = move.z0 + (move.z1 - move.z0) * t
    hit.nx = axisIsX ? -Math.sign(face) : 0
    hit.ny = 0
    hit.nz = axisIsX ? 0 : -Math.sign(face)
    hit.d = hit.nx * hit.x + hit.nz * hit.z
  }
  return best < Infinity
}

/** Every 30 frames one of the arsenal's blasts among six shut cars, under wind: the smoke of a burst pressing on the cars' walls. */
const burst = (): { world: VfxWorld; frame: (frame: number) => void } => {
  // the smoke is what is guarded: the chunks' trails keep the pages' rest rule so their embers draw the same numbers as when the hash was taken
  const world = createVfx({ seed: 7, profile: 'high', areaCap: false, lod: LOD_LAB, debrisRest: 'labQuarterTurn' })
  world.setCamera([10, 6.5, 14])
  world.setWind([0.5, 0, 0.2])
  for (let car = 0; car < 6; car++) world.enclose(`car${car}`, { center: [car * 3 - 6, 0.8, 2], halfSize: [2, 0.7, 0.9] })
  // the random draws of `through`: a seeping wall and a wall with a rated hole
  world.enclose('leaky', { center: [0, 0.8, -2], halfSize: [2, 0.7, 0.9], leak: 0.8 })
  world.enclose('holed', { center: [5, 0.8, -2], halfSize: [2, 0.7, 0.9], openings: [{ center: [0, 0, 0.9], halfSize: [1, 0.5, 0.2], rate: 1.5 }] })
  return {
    world,
    frame: (frame) => {
      if (frame % 30 === 0) world.explosion(EXPLOSIVES[(frame / 30) % EXPLOSIVES.length | 0]!, [(frame % 7) - 3, 0.1, frame % 5])
      world.update(1 / 60)
    },
  }
}

/** Most the smoke's step may make per frame (bytes). Each puff near a car once boxed the eight numbers of its `confine` call (~110 kB a frame here, ~10 MB/s in the test room's burst). */
const STEP_BYTES_PER_FRAME = 1024
/**
 * Most the smoke's step and the cuts may make per frame with a host's solids declared (bytes). 85 kB a frame when the solids' step took its pad and the cuts
 * their directions as numbers (boxed by each call) and measured with `Math.hypot`; 1.1 to 1.6 kB measured since, across the inlining of the probes.
 */
const SOLID_STEP_BYTES_PER_FRAME = 2048

describe('what moving the smoke makes per frame', () => {
  it(`hundreds of puffs round six shut cars: under ${STEP_BYTES_PER_FRAME} bytes a frame, garbage included`, { timeout: 120000 }, async () => {
    const { world, frame } = burst()
    // warm: the JIT optimises the step before it is measured, as in a game that has run a while
    for (let at = 0; at < 4000; at++) frame(at)
    const session = new Session()
    session.connect()
    await session.post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
    for (let at = 0; at < FRAMES; at++) frame(at)
    const { profile } = await session.post('HeapProfiler.stopSampling')
    session.disconnect()
    const perFrame = stepBytes(profile.head as unknown as ProfileNode) / FRAMES
    // a rename of the step's functions would make the sum 0 and pass: prove the sample had smoke at the walls
    expect(typeof Enclosures.prototype.confineMove).toBe('function')
    let puffFrames = 0
    let calls = 0
    let stopped = 0
    const enclosures = world.enclosures()
    const confineMove = Enclosures.prototype.confineMove
    enclosures.confineMove = (move, dt) => {
      calls++
      const isStopped = confineMove.call(enclosures, move, dt)
      if (isStopped) stopped++
      return isStopped
    }
    for (let at = 0; at < 120; at++) {
      frame(FRAMES + at)
      if (world.pools().puffs.items.length > 0) puffFrames++
    }
    expect(puffFrames).toBe(120)
    expect(calls).toBeGreaterThan(0)
    expect(stopped).toBeGreaterThan(0)
    console.log(JSON.stringify({ name: 'puff-allocations', bytesPerFrame: Math.round(perFrame) }))
    expect(perFrame).toBeLessThan(STEP_BYTES_PER_FRAME)
  })

  it(`the same blasts in a walled room the host declares (\`VfxWorld.solid\`): the smoke stopped and cut at the walls, under ${SOLID_STEP_BYTES_PER_FRAME} bytes a frame`, { timeout: 120000 }, async () => {
    const { world, frame } = burst()
    world.solid('room', wallStep)
    for (let at = 0; at < 4000; at++) frame(at)
    const session = new Session()
    session.connect()
    await session.post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
    for (let at = 0; at < FRAMES; at++) frame(at)
    const { profile } = await session.post('HeapProfiler.stopSampling')
    session.disconnect()
    const perFrame = stepBytes(profile.head as unknown as ProfileNode, SOLID_STEP) / FRAMES
    // the sample had balls cut at the walls: the new path ran
    let cut = 0
    for (let at = 0; at < 120; at++) {
      frame(FRAMES + at)
      for (const puff of world.pools().puffs.items) if (puff.cuts.some((c) => c.on && Math.abs(c.ny) < 0.5)) cut++
    }
    expect(cut).toBeGreaterThan(0)
    console.log(JSON.stringify({ name: 'puff-allocations-solids', bytesPerFrame: Math.round(perFrame) }))
    expect(perFrame).toBeLessThan(SOLID_STEP_BYTES_PER_FRAME)
  })

  // the puffs' state every frame, recorded with the code that boxed its calls (origin/main 80680fa51): reusing the step changes no byte
  it('moves the smoke as before: the same puffs, frame by frame, with 24 thousand of them stopped at a wall', () => {
    const { world, frame } = burst()
    let stopped = 0
    const confineMove = Enclosures.prototype.confineMove
    const enclosures = world.enclosures()
    enclosures.confineMove = (move, dt) => {
      const isStopped = confineMove.call(enclosures, move, dt)
      if (isStopped) stopped++
      return isStopped
    }
    const hash = createHash('sha256')
    for (let at = 0; at < 900; at++) {
      frame(at)
      const puffs = world.pools().puffs.items
      const state = new Float64Array(puffs.length * 9)
      puffs.forEach((puff, index) => state.set([puff.x, puff.y, puff.z, puff.vx, puff.vy, puff.vz, puff.size, puff.age, puff.heat], index * 9))
      hash.update(new Uint8Array(state.buffer))
    }
    const message = 'this hash guards the confinement refactor: on an intended tuning change, re-record it (and the stop count) from the code before the change'
    // re-recorded when the puffs began to look for the walls within their reach (the stops count those probes too, not the step that meets a wall), a probe stopped drawing from the
    // cabins' stream, and the dust of a blast began to be born from the blast itself; the blast's stones stop at the walls too (546 more stops, and the trail a hot stone leaves follows it off the wall); and when a puff came to keep three
    // cuts, a corner's walls (one probe a turn more for the third cut, each way looked along less often, and the wall a cut holds looked at again from off its face: 1774 fewer stops, the puffs moved as before))
    // and again when a particle inside a closed space began to be held its own pad off the walls (by its middle at the wall, half a flame stood out through a car's roof): 122 more stops
    // and again when the rocket blasts (at4_84mm among them) stopped smoking for 6.5 s: smoke of at most 4 s, 126 fewer stops
    expect(stopped, message).toBe(38994)
    expect(hash.digest('hex'), message).toBe('34853a798398e10d272744322f060a1f940cb4b02b9aebc1735c620900cf3b44')
  })
})
