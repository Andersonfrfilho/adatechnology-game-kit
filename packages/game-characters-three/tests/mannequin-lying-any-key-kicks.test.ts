import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AWAY, openLyingBench, pressCase, REACTS, WATCHED } from './helpers/lying-bench'
import type { LyingBench, LyingCase } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * The kick keys hit who is on the floor (owner, 2026-12-27): they go down at that body, whether it is out cold, fell or is getting up, without looking down at it; looking level every kick was thrown over who
 * lay there, and from past its feet the sweep's key swept the air, as the kicks did at one getting up.
 */
const ID = 'average_f'
const CASES: readonly LyingCase[] = [
  ['out', 'K', 'level', 'head', 'third'],
  ['out', 'AltK', 'level', 'side', 'first'],
  ['lie', 'ShiftK', 'level', 'feet', 'first'],
  ['lie', 'KK', 'level', 'head', 'third'],
  ['lie', 'J', 'down', 'feet', 'third'],
  ['rise', 'AltK', 'level', 'feet', 'first'],
  ['rise', 'J', 'level', 'feet', 'first'],
]

describe('the kick keys at who is on the floor', () => {
  let bench: LyingBench
  beforeAll(async () => {
    bench = await openLyingBench(ID)
  }, 300000)

  it.each(CASES)('%s, %s, looking %s, by the %s, %s person', async (...given) => {
    const { row, ok } = await pressCase(bench, ID, given)
    expect(ok, row).toBe(true)
  }, 300000)

  // knocked out by a blow on its feet, not by the flag alone: it falls by the knockout's own fall
  it('a body a blow knocked out takes the kick thrown looking level', async () => {
    const { play, room, frames, node, down, lies, fell, press, settled, rested, bodyOf, standAt } = bench
    // once down and up again: the clips of its fall are solved
    await fell()
    lies(0)
    frames(1500, () => down() === null)
    rested(ID)
    const vitals = play.fightVitals(ID)!
    vitals.state.health = 3
    const head = node('head')
    standAt(ID, 0.7, [head.x, head.y, head.z])
    frames(2)
    lies(1e6)
    press('click')
    frames(900, () => down() === 'lie' && settled())
    expect([vitals.state.knockedOut, down()]).toEqual([true, 'lie'])
    const chest = node('thoracic'), { x, z } = bodyOf(ID)
    const way = new THREE.Vector3(x - chest.x, 0, z - chest.z).setLength(AWAY).add(chest)
    room.look([way.x, 1.6, way.z], [chest.x, 1.6, chest.z])
    frames(2)
    const { unconscious } = play.fight.groundKicks
    press('K')
    let before = Float64Array.from(play.shownPoseOf(ID)!), moved = 0
    const { contacts } = play.fight
    for (let i = 0; i < WATCHED; i++) {
      frames(1)
      const pose = play.shownPoseOf(ID)!
      if (play.fight.contacts === contacts) before = Float64Array.from(pose)
      // (past the root's own place)
      else for (let slot = 6; slot < pose.length; slot++) moved = Math.max(moved, Math.abs(pose[slot]! - before[slot]!))
    }
    // (on somebody out cold it takes nothing more: counted apart)
    expect(play.fight.groundKicks.unconscious).toBe(unconscious + 1)
    expect(moved).toBeGreaterThanOrEqual(REACTS)
  }, 300000)

  it('a crouched player kicks who is on the floor, looking level', async () => {
    const { play, room, frames, node, down, fell, press, settled } = bench
    await fell()
    play.fightVitals(ID)!.reset()
    const chest = node('thoracic'), head = node('head')
    const axis = head.clone().sub(chest).setY(0).normalize()
    const from = new THREE.Vector3(axis.z, 0, -axis.x).multiplyScalar(AWAY).add(chest)
    room.look([from.x, 1.6, from.z], [chest.x, 1.6, chest.z])
    frames(300, settled)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }))
    frames(60)
    expect(bench.host.player().crouching).toBe(true)
    const { health } = play.fightVitals(ID)!.state
    press('K')
    frames(WATCHED)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' }))
    frames(60)
    expect(down()).toBe('lie')
    expect(play.fightVitals(ID)!.state.health).toBeLessThan(health)
  }, 300000)
})
