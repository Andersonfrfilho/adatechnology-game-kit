import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, onTestFinished, vi } from 'vitest'

import { openLyingBench, WATCHED } from './helpers/lying-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/** With somebody on its feet in reach too, a body on the floor does not take a kick the aim is not on (owner, 2026-12-27: the aim decides). */
/** How far apart the two are brought (metres), the angle they are seen at from where the player stands, and how far past who lies it looks toward the other (degrees). */
const APART = 1
const SHOVE = 6
const ASIDE = 100
const PAST_LYING = 25

/** One lying, the other shoved away from it until `APART`. */
const laidApart = async () => {
  const [ID, STANDS] = ['elder_m', 'tall_m']
  const bench = await openLyingBench(ID)
  const { play, room, frames, node, fell, settled } = bench
  // a room left in the play mode takes the keys pressed at the next one
  onTestFinished(() => play.exit())
  expect(play.cast(STANDS, 'untrained')).toBe(true)
  await fell()
  const stands = () => play.others.find((other) => other.id === STANDS)!
  const apart = (): number => Math.hypot(stands().x - node('thoracic').x, stands().z - node('thoracic').z)
  for (let i = 0; i < 12 && apart() > APART + 0.3; i++) {
    const chest = node('thoracic'), { x, z } = stands()
    const way = new THREE.Vector3(x - chest.x, 0, z - chest.z).normalize()
    room.look([x + way.x * 0.6, 1.6, z + way.z * 0.6], [x, 1.35, z])
    frames(2)
    play.shove({ impulse: SHOVE })
    frames(240, () => settled() && play.npcOf(STANDS)!.hurt === null)
  }
  const healths = (): readonly number[] => [ID, STANDS].map((id) => play.fightVitals(id)!.state.health)
  const fresh = (): void => {
    frames(600, () => settled() && play.npcOf(STANDS)!.hurt === null && play.npcOf(STANDS)!.kick.kicked === null)
    for (const id of [ID, STANDS, 'player']) play.fightVitals(id)!.reset()
  }
  /** Presses K and gives back what each of the two lost. */
  const lostBy = (): readonly [number, number] => {
    const before = healths()
    bench.press('K')
    frames(WATCHED)
    return healths().map((health, i) => before[i]! - health) as [number, number]
  }
  return { ...bench, ID, STANDS, stands, fresh, lostBy }
}

it('looking level over who lies, a fighter off to a side does not take the kick', async () => {
  const { room, frames, node, stands, fresh, lostBy, marked } = await laidApart()
  fresh()
  const chest = node('thoracic'), other = stands()
  // the place near who lies from which the two are nearest to `ASIDE` degrees apart, the one standing in the kick's reach
  let from = chest, off = Infinity, told = ''
  for (let turn = 0; turn < 360; turn += 2) for (const away of [0.4, 0.5, 0.6, 0.7]) {
    const at = new THREE.Vector3(chest.x + Math.sin((turn * Math.PI) / 180) * away, 0, chest.z + Math.cos((turn * Math.PI) / 180) * away)
    const a = new THREE.Vector2(chest.x - at.x, chest.z - at.z), b = new THREE.Vector2(other.x - at.x, other.z - at.z)
    const angle = (Math.acos(a.dot(b) / a.length() / b.length()) * 180) / Math.PI
    if (b.length() > 1.3 || Math.abs(angle - ASIDE) >= off) continue
    off = Math.abs(angle - ASIDE)
    from = at
    told = `${angle.toFixed(0)} degrees aside, ${b.length().toFixed(2)} m off`
  }
  expect(off, told).toBeLessThan(10)
  // looking past who lies, toward the one standing, on neither of them: the one on the floor is the nearer to the way it looks
  const toLying = Math.atan2(chest.x - from.x, chest.z - from.z)
  const apartBy = Math.atan2(other.x - from.x, other.z - from.z) - toLying
  const yaw = toLying + Math.sign(Math.sin(apartBy)) * ((PAST_LYING * Math.PI) / 180)
  room.look([from.x, 1.6, from.z], [from.x + Math.sin(yaw), 1.6, from.z + Math.cos(yaw)])
  frames(2)
  const [lying, standing] = lostBy()
  expect([lying > 0, standing], `${told}, mark ${marked()}`).toEqual([true, 0])
}, 300000)

it('looking a little down past one standing, the kick goes where the mark is, not to who lies nearer', async () => {
  const { room, frames, node, stands, fresh, lostBy, marked } = await laidApart()
  fresh()
  const chest = node('thoracic'), other = stands()
  // the player short of who lies, in line with the two, looking a little down and past the one standing
  const way = new THREE.Vector3(other.x - chest.x, 0, other.z - chest.z).normalize()
  const from = chest.clone().addScaledVector(way, -0.25)
  const ahead = Math.hypot(other.x - from.x, other.z - from.z)
  const yaw = Math.atan2(other.x - from.x, other.z - from.z) + (20 * Math.PI) / 180
  room.look([from.x, 1.6, from.z], [from.x + Math.sin(yaw) * ahead, 1.45, from.z + Math.cos(yaw) * ahead])
  frames(2)
  expect(marked()).not.toBeNull()
  const [lying, standing] = lostBy()
  expect([lying, standing > 0], `mark ${marked()}, ${ahead.toFixed(2)} m off`).toEqual([0, true])
}, 300000)
