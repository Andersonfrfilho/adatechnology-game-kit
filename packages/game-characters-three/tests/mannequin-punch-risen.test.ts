import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * A punch thrown at a body on the floor that is on its feet by the contact lands as a punch at a body standing (a reaction, and a fall when it knocks it out; nothing kept for the next fall), and a body
 * knocked out gets up from the floor without going back to the pose it had before the blow.
 */
const ID = 'average_f'
/** Frames after the body is nearly standing that the punch is pressed, so it is up before the contact. */
const PRESSED_AFTER = 46
const JOINTS = ['head', 'wristL', 'wristR', 'kneeL', 'kneeR', 'pelvis']

/** A body knocked out on the floor; a `fighter` has its guard up as the blow arrives. */
const knockedDown = async (temperament: 'untrained' | 'fighter' = 'untrained') => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 0.5 }
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, rested, standAt, placeOf, punch } = bench
  expect(play.cast(ID, temperament)).toBe(true)
  rested(ID)
  standAt(ID, 0.65, placeOf(ID, 'head'))
  frames(2)
  if (temperament === 'fighter') frames(600, () => play.npcOf(ID)!.armed > 0.9)
  play.fightVitals(ID)!.state.health = 1
  punch(ID, 'punch_right')
  for (let i = 0; i < 600 && play.npcOf(ID)!.kick.down === null; i++) {
    frames(1)
    if (play.npcOf(ID)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(ID)!.kick.down).not.toBeNull()
  // it goes down at once, its rises solved while it lies: no frame here gives them the time
  await play.ready()
  kept.mockRestore()
  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${ID}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  return { ...bench, node }
}

describe('a punch at a body that was on the floor', () => {
  it.each([['awake', false], ['knocked out by it', true]] as const)('on its feet by the contact, %s: it lands as on a body standing', async (_, fells) => {
    const { play, room, frames, avatar, node, bodyOf } = await knockedDown()
    // the last of the getting up: the punch is pressed at a body still down, which is up before the fist arrives
    frames(1200, () => play.npcOf(ID)!.kick.down === 'rise' && node('pelvis').y > 0.84)
    frames(PRESSED_AFTER)
    expect(play.npcOf(ID)!.kick.down).toBe('rise')
    const vitals = play.fightVitals(ID)!
    vitals.reset()
    const at = node('kneeL').add(node('kneeR')).divideScalar(2)
    const way = bodyOf(ID).yaw
    room.look([at.x + Math.sin(way) * 0.55, 1.6, at.z + Math.cos(way) * 0.55], [at.x, at.y, at.z])
    frames(1)
    const { contacts, hits } = play.fight
    expect(play.act('punch_right')).toBe(true)
    expect(play.fight.punch).not.toBeNull()
    let fresh = 0
    let down: string | null = 'rise'
    frames(120, () => {
      if (play.fight.contacts > contacts) return true
      // (a body down gets its health back while the punch flies)
      if (fells) vitals.state.health = 1
      fresh = vitals.state.health
      down = play.npcOf(ID)!.kick.down
      return false
    })
    expect(avatar().fight.strike).not.toBeNull()
    // up before the fist arrived (the frame of the contact may already fell it again)
    expect(down).toBeNull()
    expect(play.fight.hits).toBeGreaterThan(hits)
    expect(vitals.state.health).toBeLessThan(fresh)
    expect(play.npcOf(ID)!.kick.groundKicked).toBeNull()
    if (!fells) return
    frames(120, () => play.npcOf(ID)!.kick.down !== null)
    expect(play.npcOf(ID)!.kick.down).not.toBeNull()
  }, 600000)

  it('knocked out, it gets up without a jump back to the pose it had before the blow', async () => {
    const { play, frames, node } = await knockedDown('fighter')
    let last = JOINTS.map(node)
    let jump = 0
    frames(1200, () => {
      const down = play.npcOf(ID)!.kick.down
      const now = JOINTS.map(node)
      if (down === null) jump = Math.max(...now.map((at, i) => at.distanceTo(last[i]!)))
      last = now
      return down === null
    })
    expect(play.npcOf(ID)!.kick.down).toBeNull()
    console.log(`punch risen: a joint moved ${(jump * 100).toFixed(1)} cm on the first frame up`)
    expect(jump).toBeLessThan(0.06)
  }, 600000)
})

describe('a body of the pair struck by the player', () => {
  it('runs its blow and the carry of its pose once a frame', async () => {
    const { createPoseCarry } = pure
    const ran: number[] = []
    const spy = vi.spyOn(pure, 'createPoseCarry').mockImplementation((skeleton, seconds) => {
      const carry = createPoseCarry(skeleton, seconds)
      const at = ran.push(0) - 1
      return { ...carry, lay: (pose, dt) => ((ran[at] = ran[at]! + dt), carry.lay(pose, dt)) }
    })
    const bench = await openPunchBench({ perTest: true })
    const { play, room, frames } = bench
    frames(600, () => play.pair !== null && play.pair.entry >= 1)
    const [body] = play.pair!.bodies
    const { avatar } = bench
    // the first blow asks for its staging (solved off the frame): thrown again until the body answers it with one
    for (let shot = 0; shot < 8 && play.fight.reacting.length === 0; shot++) {
      const { x, z, yaw } = body!.place
      const roots: THREE.Object3D[] = []
      room.scene.traverse((o) => void (o.name.startsWith('play-') && o.position.x === x && o.position.z === z && o.getObjectByName('head') && roots.push(o)))
      const head = roots[0]!.getObjectByName('head')!.getWorldPosition(new THREE.Vector3())
      // from its side: its partner is in front of it
      room.look([head.x + Math.cos(yaw) * 0.55, 1.6, head.z - Math.sin(yaw) * 0.55], [head.x, head.y, head.z])
      frames(1)
      const { hits } = play.fight
      expect(play.act('punch_right')).toBe(true)
      frames(120, () => play.fight.hits > hits)
      if (play.fight.reacting.length === 0) {
        frames(200, () => avatar().fight.state === 'off')
        await play.ready()
      }
    }
    expect(play.fight.reacting.length).toBeGreaterThan(0)
    let most = 0
    for (let i = 0; i < 20; i++) {
      const before = [...ran]
      frames(1)
      most = Math.max(most, ...ran.map((total, at) => total - before[at]!))
    }
    spy.mockRestore()
    expect(most).toBeLessThan(1.5 / 60)
  }, 600000)
})
