import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { AWAY, openLyingBench, WATCHED } from './helpers/lying-bench'
import type { LyingBench } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * K at a body on its way down, at several frames of its fall (owner, 2026-12-27: any attack key hits who is down), and at one on the floor whose marked region is past the foot: the kick goes at the head or the
 * ribs of that body.
 */
const ID = 'elder_m'
/** How far the kick reaches without a step (`GROUND_KICK.reach` of game-characters), and how much farther the leg marked is asked to be, metres. */
const FOOT = 0.78
const PAST = 0.12
const AHEAD = (25 * Math.PI) / 180
/** Frames into the fall the key is pressed at; null, the frame it lands. */
const FRAMES = [3, 12, 20, 25, 30, null] as const

describe('K at a body on its way down', () => {
  let bench: LyingBench
  beforeAll(async () => {
    bench = await openLyingBench(ID)
    // once down and up again: the clips of its fall are solved
    await bench.fell()
  }, 300000)
  // a room left in the play mode takes the keys pressed at the next one
  afterAll(() => bench.play.exit())

  it.each(FRAMES)('pressed %s frames into its fall (null: as it lands) takes health and it reacts', async (into) => {
    const { play, room, frames, node, down, lies, press, rested, bodyOf, standAt } = bench
    lies(0)
    frames(1500, () => down() === null)
    rested(ID)
    const { x, z } = bodyOf(ID)
    standAt(ID, AWAY, [x, 0.3, z])
    for (let i = 0; i < 60 && !play.npcOf(ID)!.kick.fallReady; i++) {
      frames(5)
      await play.ready()
    }
    play.setKickRoll(() => 0.99)
    frames(20)
    lies(1e6)
    play.kick('sweep')
    frames(300, () => down() !== null)
    lies(1e6)
    if (into === null) frames(300, () => down() === 'lie')
    else frames(into)
    expect(down()).toBe(into === null ? 'lie' : 'fall')
    // from the side the player is on, as near as it stood for the sweep
    const chest = node('thoracic')
    const from = (room.camera as THREE.PerspectiveCamera).position.clone().sub(chest).setY(0).setLength(AWAY).add(chest)
    room.look([from.x, 1.6, from.z], [chest.x, 1.6, chest.z])
    const { health } = play.fightVitals(ID)!.state
    let reacted: string | null = null
    press('K')
    for (let i = 0; i < WATCHED + 40; i++) {
      frames(1)
      reacted = play.npcOf(ID)!.kick.groundKicked ?? reacted
    }
    expect(play.fightVitals(ID)!.state.health).toBeLessThan(health)
    expect(reacted).not.toBeNull()
  }, 300000)
})

describe('a region marked past the foot', () => {
  // the room's walk left out: the foot reaches no farther than the kick does
  let bench: LyingBench
  beforeAll(async () => {
    bench = await openLyingBench(ID, { still: true })
  }, 300000)

  it('the kick goes at the head or the ribs of that body', async () => {
    const { play, room, frames, node, fell, press, settled, marked } = bench
    await fell()
    const chest = node('thoracic')
    const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z)
    const legs = (['L', 'R'] as const).flatMap((side) => [
      [`shin${side}`, node(`knee${side}`).lerp(node(`ankle${side}`), 0.5)],
      [`thigh${side}`, node(`hip${side}`).lerp(node(`knee${side}`), 0.5)],
    ] as const)
    let found: string | null = null
    // round the chest, looking down at each part of a leg: the first place where it is marked past the foot, the ribs within it
    search: for (const off of [0.45, 0.55, 0.65]) for (let round = 0; round < 360; round += 15) for (const [region, at] of legs) {
      const from = new THREE.Vector3(Math.sin((round * Math.PI) / 180), 0, Math.cos((round * Math.PI) / 180)).multiplyScalar(off).add(chest)
      const angle = Math.abs(Math.atan2(at.x - from.x, at.z - from.z) - Math.atan2(chest.x - from.x, chest.z - from.z))
      // (the ribs ahead of it too)
      if (flat(from, at) < FOOT + PAST || Math.min(angle, 2 * Math.PI - angle) > AHEAD) continue
      room.look([from.x, 1.6, from.z], [at.x, at.y, at.z])
      frames(2)
      if (marked() !== region) continue
      found = `${region} ${flat(from, at).toFixed(2)} m off, the chest ${off} m`
      break search
    }
    expect(found).not.toBeNull()
    frames(300, settled)
    const { health } = play.fightVitals(ID)!.state
    press('K')
    frames(WATCHED)
    expect(play.fight.groundKicks.last?.aimed, found!).toMatch(/^(head|chest|stomach|ribs[LR])$/)
    expect(play.fightVitals(ID)!.state.health, found!).toBeLessThan(health)
  }, 300000)
})
