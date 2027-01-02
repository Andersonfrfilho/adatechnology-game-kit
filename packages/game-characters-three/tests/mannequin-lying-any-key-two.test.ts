import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, onTestFinished, vi } from 'vitest'

import { openLyingBench, WATCHED } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/** With both in reach: the player from the chest of who lies and from who stands, and the farthest the one standing may have been pushed to and still be in reach, metres. */
const FROM_LYING = 0.6
const FROM_STANDING = 1.05
const STILL_IN_REACH = 1.45

it('with one lying and one on its feet in reach, the aim chooses', async () => {
  const [ID, STANDS] = ['elder_m', 'tall_m']
  const { play, room, frames, node, down, lies, fell, press, settled } = await openLyingBench(ID)
  onTestFinished(() => play.exit())
  expect(play.cast(STANDS, 'untrained')).toBe(true)
  // it is swept down again and again, from one side and another, until it lies beside the one standing: it gets up where it lies, so only the falls carry it there
  const apartNow = (): number => {
    const standing = play.others.find((other) => other.id === STANDS)!
    return Math.hypot(standing.x - node('thoracic').x, standing.z - node('thoracic').z)
  }
  const together = (): boolean => apartNow() < STILL_IN_REACH + FROM_LYING - 0.1
  const gather = async (): Promise<void> => {
    for (const round of [45, -45, 90, -90, 135, -135, 180, 0]) {
      if (together()) return
      lies(0)
      frames(1500, () => down() === null)
      await fell(round)
      console.log(`any key: swept from ${round}, lies ${apartNow().toFixed(2)} m from the one standing`)
    }
  }
  await fell()
  await gather()
  const wrong: string[] = []
  // (the blows at who stands push him off: last)
  for (const [aim, which] of [['lying', 'K'], ['lying', 'J'], ['standing', 'click'], ['standing', 'K'], ['standing', 'J']] as const) {
    // (a blow at who stands pushes him off)
    await gather()
    const standing = play.others.find((other) => other.id === STANDS)!
    const chest = node('thoracic')
    const way = new THREE.Vector3(standing.x - chest.x, 0, standing.z - chest.z), apart = way.length()
    way.normalize()
    // where the player has the two at the distances asked, else in line with them, the one lying between
    const along = Math.max(-FROM_LYING, Math.min(FROM_LYING, (apart ** 2 + FROM_LYING ** 2 - FROM_STANDING ** 2) / (2 * apart)))
    const off = Math.sqrt(FROM_LYING ** 2 - along ** 2)
    const from = chest.clone().addScaledVector(way, along).add(new THREE.Vector3(way.z * off, 0, -way.x * off))
    const facing = (): void => room.look([from.x, 1.6, from.z], aim === 'standing' ? [standing.x, 1.35, standing.z] : [chest.x, chest.y, chest.z])
    facing()
    frames(300, () => settled() && play.npcOf(STANDS)!.hurt === null && play.npcOf(STANDS)!.kick.kicked === null)
    for (const id of [ID, STANDS, 'player']) play.fightVitals(id)!.reset()
    facing()
    frames(2)
    const far = Math.hypot(standing.x - from.x, standing.z - from.z)
    expect(far).toBeLessThan(STILL_IN_REACH)
    const healths = (): readonly number[] => [ID, STANDS].map((id) => play.fightVitals(id)!.state.health)
    const before = healths()
    press(which)
    frames(WATCHED)
    const [lost, lostStanding] = healths().map((health, i) => before[i]! - health) as [number, number]
    const row = `${which} aimed at the one ${aim}, the one standing ${far.toFixed(2)} m off: took ${lost.toFixed(1)} from who lies, ${lostStanding.toFixed(1)} from who stands`
    console.log(`any key: ${row}`)
    if (aim === 'lying' ? !(lost > 0 && lostStanding === 0) : !(lostStanding > 0 && lost === 0)) wrong.push(row)
  }
  expect(wrong).toEqual([])
}, 600000)
