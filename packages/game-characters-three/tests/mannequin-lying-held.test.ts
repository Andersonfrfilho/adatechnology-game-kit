import * as THREE from 'three'
import { expect, it } from 'vitest'

import type { DownState } from '../src/test-area/mannequin-fall-rise'
import { LIE_HELD, lyingFor } from '../src/test-area/mannequin-hit-rising'
import { openPunchBench } from './helpers/punch-bench'

/**
 * With somebody in reach the blow always lands (owner), on a body that was about to get up too: pressed some frames before its rise it is thrown at the floor, and the body lies there until it comes (the trunk turned
 * 35 to 77 degrees on the way, the fist stopped 2 to 4 cm off the skin and nothing counted). The hold is of the blow in flight alone: over or cut, the body gets up.
 */
const ID = 'average_f'
const AWAY = 0.9
const EYE = 1.6
const ON_SKIN = 0.02
const BEFORE = [3, 8, 15] as const
const BLOWS = [['jab', 'head'], ['punch_right', 'thoracic'], ['kick', 'thoracic']] as const
let opened: ReturnType<typeof openPunchBench> | null = null
let lies = 0

/** The body swept onto its back `before` frames from its rise, the player at its feet's side looking at `joint` of it. */
const lay = async (before: number, joint: string) => {
  const bench = await (opened ??= openPunchBench())
  const { play, room, frames, rested, bodyOf } = bench
  const node = (name: string): THREE.Vector3 => room.scene.getObjectByName(`play-${ID}`)!.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  const phase = () => play.npcOf(ID)!.kick.down
  const fall = async (): Promise<void> => {
    for (let i = 0; i < 600 && phase() !== null; i++) room.update(1 / 20)
    rested(ID)
    const { x, z, yaw } = bodyOf(ID)
    room.look([x + Math.sin(yaw) * AWAY, EYE, z + Math.cos(yaw) * AWAY], [x, 0.3, z])
    expect(play.fallNpc(ID, { cause: 'sweep', direction: [0, -1] })).not.toBeNull()
    frames(400, () => phase() === 'lie')
  }
  if (lies === 0) {
    play.cast(ID, 'untrained')
    play.setKickRoll(() => 0.99)
    for (let i = 0; i < 60 && !play.npcOf(ID)!.kick.fallReady; i++) {
      const { x, z, yaw } = bodyOf(ID)
      room.look([x + Math.sin(yaw) * 0.8, EYE, z + Math.cos(yaw) * 0.8], [x, 0.3, z])
      play.shove({ impulse: 1 })
      frames(60)
      await play.ready()
    }
    await fall()
    // the frames it lies with nobody at it
    frames(400, () => (lies++, phase() === 'rise'))
  }
  await fall()
  frames(lies - before - 2)
  const to = node(joint)
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3(px - to.x, 0, pz - to.z).setLength(AWAY).add(to)
  room.look([from.x, EYE, from.z], [to.x, to.y, to.z])
  frames(2)
  expect(phase()).toBe('lie')
  play.fightVitals(ID)!.reset()
  play.fightVitals('player')!.reset()
  return { ...bench, phase }
}

it.each(BLOWS.flatMap(([blow, joint]) => BEFORE.map((before) => [blow, joint, before] as const)))('%s at the %s of a body on the floor %i frames from its rise: it lies until the blow is there, and gets up', async (blow, joint, before) => {
  const { play, frames, punch, avatar, phase } = await lay(before, joint)
  const { health } = play.fightVitals(ID)!.state
  const seen = new Set<string | null>()
  const look = (): void => void seen.add(phase())
  if (blow === 'kick') {
    const { contacts } = play.fight
    expect(play.kick('front')).toBe(true)
    for (let i = 0; i < 120 && play.fight.contacts === contacts; i++) {
      look()
      frames(1)
    }
  } else {
    const shot = punch(ID, blow, look)
    expect({ hit: shot.hit, fist: shot.fist <= ON_SKIN }, `fist ${(shot.fist * 100).toFixed(1)} cm, ${shot.targets.join()}`).toEqual({ hit: true, fist: true })
  }
  look()
  expect([...seen]).toEqual(['lie'])
  expect(play.fightVitals(ID)!.state.health).toBeLessThan(health)
  let waited = 0
  frames(60, () => (waited++, phase() === 'rise'))
  expect(waited).toBeLessThanOrEqual(3)
  frames(200, () => avatar().fight.state === 'off')
}, 600000)

it('a kick kept behind a punch thrown at somebody else holds down who it goes to', async () => {
  const { play, frames, avatar, phase } = await lay(12, 'thoracic')
  const { health } = play.fightVitals(ID)!.state
  // pressed with nobody at the end of it: a blow in flight that is not the one the body waits for
  expect(avatar().fight.press('jab')).not.toBeNull()
  frames(2)
  const { contacts } = play.fight
  expect(play.kick('front')).toBe(true)
  expect(avatar().fight.waiting).toMatch(/^kick_/)
  const seen = new Set<string | null>()
  for (let i = 0; i < 180 && play.fight.contacts < contacts + 2; i++) {
    seen.add(phase())
    frames(1)
  }
  frames(1)
  expect([...seen]).toEqual(['lie'])
  expect(play.fightVitals(ID)!.state.health).toBeLessThan(health)
  let waited = 0
  frames(60, () => (waited++, phase() === 'rise'))
  expect(waited).toBeLessThanOrEqual(3)
  frames(200, () => avatar().fight.state === 'off')
}, 600000)

it('lets it get up at once when the blow is cut on its way', async () => {
  const { play, frames, phase } = await lay(3, 'head')
  expect(play.act('jab')).toBe(true)
  frames(6)
  expect(phase()).toBe('lie')
  // felled itself, its fist does not come
  expect(play.fallPlayer({ cause: 'sweep', direction: [0, -1] })).toBe(true)
  let waited = 0
  frames(60, () => (waited++, phase() === 'rise'))
  expect(waited).toBeLessThanOrEqual(3)
}, 600000)

it('holds a body down for no more than its limit, however many blows come', () => {
  const down = { phase: 'lie', t: 0, plan: { lie: 1.2 } } as DownState
  let seconds = 0
  while (down.t < down.plan.lie && seconds < 10) {
    down.t += lyingFor(down, 1 / 60)
    seconds += 1 / 60
  }
  expect(seconds).toBeGreaterThan(1.2 + LIE_HELD - 0.05)
  expect(seconds).toBeLessThan(1.2 + LIE_HELD + 0.05)
})
