import { skeleton as pure } from '@adatechnology/game-characters'
import { STREET_KINDS, createImpactTracker, nearestOnFootprint } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinStreet } from '../src/test-area/mannequin-street'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * Jumping into the pressed crowd of the room does not go through its bodies as they are drawn (owner, 2026-12-22: "quando eu pulei na multidão espremida eu atravessei os personagens"): from the
 * frame a walker's fall begins to the end of its getting up, what bars the way is as high as the body drawn (`drawnFootprintOf`), and the one who jumps on it lands on it or slides off.
 */
const JUMP = 3.99
type Floor = { readonly from: readonly [number, number]; readonly to: readonly [number, number] }
/**
 * How far (m) the player's axis (from `low` to `high` over its feet `at`) is from a body as it is drawn: from its feet on the floor to its head, `height` up. The box that bars the way is as high
 * over the heels as over the head: someone in the air over the heels of a body falling away from it is in the box for a frame, not in the body.
 */
const gapToDrawn = (floor: Floor | null, x: number, z: number, height: number, at: Float64Array, low: number, high: number): number => {
  let least = Infinity
  for (let k = 0; k <= 40; k++) {
    const t = k / 40
    const bx = floor ? floor.from[0] + (floor.to[0] - floor.from[0]) * t : x
    const bz = floor ? floor.from[1] + (floor.to[1] - floor.from[1]) * t : z
    least = Math.min(least, Math.hypot(bx - at[0]!, bz - at[2]!, Math.max(at[1]! + low - height * t, 0, height * t - at[1]! - high)))
  }
  return least
}

/** One for every case: solving the clips of a body is 15 s, a case 1 s; the clips are the same whoever asks. */
const skeletons = new Map<string, pure.Skeleton>()

describe('the pressed crowd of the room', () => {
  // the last two: at which bump the player is thrown down (0: never), and the seed
  it.each([
    ['walking', 1.6, 1 / 60, 0, 1],
    ['running', 5, 1 / 60, 0, 1],
    // ten frames a second (a machine under load): the engine went six steps before the drawing answered for a fall, and the player stood in the body for a second
    ['running, slow frames', 4.4, 0.1, 0, 1],
    // thrown down at its first bump, among bodies falling back over it: it lay in the legs of one for as long as that lay there (39 frames), the box of it having leapt over the player
    ['running and thrown down', 4.4, 1 / 60, 1, 1],
    ['running and thrown down, slow frames', 4.4, 1 / 15, 1, 1],
    ['running and thrown down, twenty frames a second', 4.4, 0.05, 1, 1],
    // thrown down at its fourth bump, on top of the ones already down: as they got up it went up with them to 1.75 m and stayed there
    ['running and thrown down on the fallen', 5, 1 / 60, 4, 1],
    ['running and thrown down on the fallen, twenty frames a second', 5, 0.05, 4, 3],
  ] as const)('lets nobody through a drawn body: the player jumps into it %s', async (name, speed, frame, thrownAt, seed) => {
    const falls = thrownAt > 0
    let bumps = 0
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    const at = new Float64Array(3)
    let playing = false
    let down = false
    /** How high the player's feet get once down for a second (m): the bodies under it get up, it does not go up with them. */
    let high = 0
    let downFor = 0
    let thrown = (): void => undefined
    const track = createImpactTracker()
    const street = createMannequinStreet({
      THREE: () => THREE,
      scene: () => new THREE.Scene(),
      physics: () => loop,
      grid: GRID_ROW,
      skeletonOf: (body) => {
        let found = skeletons.get(body.id)
        if (!found) skeletons.set(body.id, (found = pure.buildSkeleton(mannequinMeasuresOf(body))))
        return found
      },
      animationOf: (skeleton, id) => [...pure.bodyAnimationsOf(skeleton), ...pure.ground.groundAnimationsOf(skeleton)].find((animation) => animation.id === id),
      solve: (_kind, _input, here, wanted, apply, settled) =>
        setTimeout(() => {
          if (wanted()) apply(here())
          settled()
        }, 0),
      player: () => (playing ? { x: at[0]!, z: at[2]!, yaw: 0, mass: 75, radius: 0.3 } : null),
      pushPlayer: () => {
        thrown()
        return null
      },
      kinds: [STREET_KINDS[0]!],
    })
    await street.warm()
    street.start(36, { seed, centre: [0, 0], drawing: 'gpu', pressed: true })
    while (street.stats.built < 36 || street.stats.clipsDone < street.stats.clipsAsked) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      loop.step(1 / 60)
      street.step(1 / 60)
    }
    const me = world.createCharacter({ position: [0.1, 0, -3.2], radius: 0.3, halfHeight: 0.6, mass: 75, strength: 400, stepHeight: 0.4, shadow: 'agent' })
    loop.add({ beforeStep: (h: number) => world.moveCharacter(me, 0, down ? 0 : speed, h) }, 'actors')
    // the room's player down: it lies where it fell, its capsule a third as high (`createWalker`, prone)
    if (falls) thrown = () => void (++bumps >= thrownAt && (down ||= world.setCharacterShape(me, { radius: 0.2, halfHeight: 0.1 })))
    world.readCharacter(me, at, 0)
    playing = true
    let jumps = 0
    let inside = 0
    let first = ''
    // through the falls, the lies and the first getting ups, pushing on all the while
    for (let f = 0; f * frame < 10; f++) {
      if (!falls && world.characterSupported(me) && at[2]! > -2 && at[2]! < 2 && f % Math.round(1 / 3 / frame) === 0) {
        world.pushCharacter(me, [0, 75 * JUMP, 0])
        jumps++
      }
      loop.step(frame)
      world.readCharacter(me, at, 0)
      if (down) downFor += frame
      if (downFor > 1) high = Math.max(high, at[1]!)
      track.step(at[0]!, at[2]!, frame)
      street.step(frame)
      for (const agent of street.flow!.agents) {
        const walker = street.walker(agent.id)!
        const floor = walker.down ? street.flow!.footprintOf(agent.id) : null
        const near = floor ? nearestOnFootprint(floor, at[0]!, at[2]!).d : Math.hypot(walker.x - at[0]!, walker.z - at[2]!)
        const height = floor?.height ?? 1.7
        // the player's axis within the body's own thickness, and its feet lower than the body's top: inside it (with slow frames or lying at its heels, inside the body as drawn)
        if (frame > 0.05 || falls ? gapToDrawn(floor, walker.x, walker.z, height, at, down ? 0.2 : 0.3, down ? 0.4 : 1.5) < 0.25 : near < 0.25 && at[1]! < height - 0.12) {
          inside++
          if (!first) first = `t ${(f * frame).toFixed(2)} s, ${walker.down ?? walker.state}, body ${height.toFixed(2)} m high, feet at ${at[1]!.toFixed(2)} m, ${(near * 100).toFixed(0)} cm off its axis`
        }
      }
    }
    const felled = street.stats.flow!.falls
    console.log(`street-jump: ${name}: ${jumps} jumps, ${felled} falls, player to z ${at[2]!.toFixed(2)}, ${high.toFixed(2)} m high while down, ${inside} frames inside a drawn body ${first}`)
    street.stop()
    world.dispose()
    if (falls) {
      expect(down).toBe(true)
      expect(high).toBeLessThan(0.6)
      expect(at[1]).toBeLessThan(0.05)
    } else expect(jumps).toBeGreaterThan(0)
    expect(felled).toBeGreaterThan(0)
    expect(inside).toBe(0)
  }, 120_000)
})
