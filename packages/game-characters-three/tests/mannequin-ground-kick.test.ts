import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * Kicking a body on the floor in the play mode (owner, 2026-12-21: "chutar quem está no chão"): a body swept down lies on the floor; the player's kick near it is the stomp (near) or the low kick
 * (farther), at the head or the ribs, the one it looks at; the foot stops on the body (the distance from the foot to the point aimed at, at the contact, under `KICK_TOLERANCE`), the region takes
 * the damage, the body curls up or turns its head away and is pushed a little.
 */

const open = () => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    aimReadout: true,
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      struck: (hit) => room.strikePlayer(hit),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, each?: (frame: number) => boolean | void): number => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (each?.(i)) return i + 1
    }
    return count
  }
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
  }
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const standAt = (id: string, at: number, height = 1.2): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, height, body.z])
  }
  const guard = (on: boolean): void => {
    if (on) dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    else window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }
  /** Where a joint of body `id` is drawn (world). */
  const jointOf = (id: string, joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  /** Body `id` swept down onto the floor, lying: the frames it has lain. */
  const sweptDown = async (id: string): Promise<void> => {
    expect(play.cast(id, 'untrained')).toBe(true)
    await settle()
    frames(30)
    standAt(id, 0.8, 0.3)
    guard(true)
    frames(5)
    await settle()
    expect(play.npcOf(id)!.kick.fallReady).toBe(true)
    guard(false)
    frames(30)
    standAt(id, 0.8, 0.3)
    frames(10)
    play.setKickRoll(() => 0.99)
    expect(play.kick('sweep')).toBe(true)
    expect(frames(120, () => play.npcOf(id)!.kick.down === 'lie')).toBeLessThan(120)
  }
  /** The player `at` metres along the floor from the drawn `joint` of body `id` (from the side the player stands on), looking at it. */
  const lookAt = (id: string, joint: string, at: number): void => {
    const target = jointOf(id, joint)
    const player = room.camera.getWorldPosition(new THREE.Vector3())
    const dx = player.x - target.x
    const dz = player.z - target.z
    const length = Math.hypot(dx, dz) || 1
    room.look([target.x + (dx / length) * at, 1.6, target.z + (dz / length) * at], [target.x, target.y, target.z])
  }
  return { room, play, frames, settle, sweptDown, lookAt, jointOf, standAt }
}

describe('kicking a body on the floor in the play mode', () => {
  it.each([
    ['thoracic', 0.4, 'stomp', 'ribs'],
    ['head', 0.7, 'low', 'head'],
  ] as const)('looking at the %s from %s m: the %s at the %s, the foot on the body, the damage, the reaction and the push', async (joint, at, kind, region) => {
    const { play, frames, settle, sweptDown, lookAt, jointOf } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    await sweptDown(id)
    lookAt(id, joint, at)
    frames(2)
    const health = play.npcOf(id)!.vitals.health
    const pelvis = jointOf(id, 'pelvis')
    const kneeBefore = play.shownPoseOf(id)![pure.poseSlot(play.npcOf(id)!.skeleton, 'kneeL', 'flexion')]!
    expect(play.kick('front')).toBe(true)
    expect(play.fight.strike).toMatch(new RegExp(`^kick_${kind}_`))
    let reacted = 0
    frames(60, () => {
      const kicked = play.npcOf(id)!.kick.groundKicked
      if (kicked) reacted = Math.max(reacted, play.shownPoseOf(id)![pure.poseSlot(play.npcOf(id)!.skeleton, 'kneeL', 'flexion')]! - kneeBefore)
    })
    const kicks = play.fight.groundKicks
    console.log(`ground kick: ${JSON.stringify(kicks)}; knee drawn in ${reacted.toFixed(1)} degrees; pelvis moved ${(jointOf(id, 'pelvis').distanceTo(pelvis) * 100).toFixed(1)} cm`)
    expect(kicks.thrown).toBe(1)
    expect(kicks.landed).toBe(1)
    expect(kicks.last?.kind).toBe(kind)
    expect(kicks.last?.region).toBe(region)
    // the foot stopped on the body: within the room's tolerance of the point aimed at on it
    expect(kicks.last!.short).toBeLessThanOrEqual(0.06)
    expect(play.npcOf(id)!.vitals.health).toBeLessThan(health)
    expect(kicks.last!.damage).toBeCloseTo(health - play.npcOf(id)!.vitals.health, 6)
    // the reaction: the knees drawn in (the ribs) or a little (the head); the body pushed along the kick
    expect(reacted).toBeGreaterThan(region === 'ribs' ? 15 : 5)
    expect(jointOf(id, 'pelvis').distanceTo(pelvis)).toBeGreaterThan(0.02)
  }, 300000)

  it('looking level over a body on the floor, nobody else in reach: the kick goes down at it all the same', async () => {
    const { play, frames, settle, sweptDown, jointOf, room } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    await sweptDown(id)
    const target = jointOf(id, 'head')
    const player = room.camera.getWorldPosition(new THREE.Vector3())
    const length = Math.hypot(player.x - target.x, player.z - target.z) || 1
    // 0.7 m from the head, looking level (the eyes at the same height as the target)
    room.look([target.x + ((player.x - target.x) / length) * 0.7, 1.6, target.z + ((player.z - target.z) / length) * 0.7], [target.x, 1.6, target.z])
    frames(2)
    // (the page keeps the line of every room opened in the file: this one's is the last)
    const mark = [...document.querySelectorAll<HTMLElement>('[data-testid="mannequin-aim"]')].at(-1)?.dataset['region']
    expect(mark).toBeTruthy()
    expect(play.kick('front')).toBe(true)
    expect(play.fight.strike).toMatch(/^kick_(low|stomp)_/)
    frames(60)
    expect(play.fight.groundKicks.landed).toBe(1)
    // at the region marked, as the punches
    expect(play.fight.groundKicks.last!.aimed).toBe(mark)
    expect(play.fight.groundKicks.last!.short).toBeLessThanOrEqual(0.06)
    expect(play.fight.groundKicks.last!.damage).toBeGreaterThan(0)
  }, 300000)

  it('a body swept down and knocked out by the kicks on the floor wakes when it gets up: no blow is refused afterwards, no health under 0', async () => {
    const { play, frames, settle, sweptDown, lookAt, standAt } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    await sweptDown(id)
    // the body is one blow from a knockout (the sweep's lie is too short for the many kicks it takes from full health)
    const state = play.fightVitals(id)!.state
    state.health = 5
    lookAt(id, 'head', 0.7)
    frames(2)
    expect(play.kick('front')).toBe(true)
    frames(60)
    const vitals = () => play.npcOf(id)!.vitals
    console.log(`knocked out by the kick: ${JSON.stringify(play.fight.groundKicks)}, health ${vitals().health}`)
    expect(play.fight.groundKicks.landed).toBe(1)
    expect(state.knockedOut).toBe(true)
    expect(play.fight.knockouts).toBe(1)
    expect(vitals().health).toBeGreaterThanOrEqual(0)
    // lying out: a kick more moves the body but takes nothing
    const health = vitals().health
    lookAt(id, 'head', 0.7)
    frames(2)
    if (play.npcOf(id)!.kick.down === 'lie' && play.kick('front')) frames(60)
    expect(vitals().health).toBe(health)
    // up again: awake, so a blow takes health
    expect(frames(1800, () => play.npcOf(id)!.kick.down === null)).toBeLessThan(1800)
    expect(play.npcOf(id)!.vitals.knockedOut).toBe(false)
    expect(play.npcOf(id)!.kick.groundKicked).toBeNull()
    // and a punch takes health from it again (before the fix a body that got up knocked out stayed immune for good)
    const before = play.npcOf(id)!.vitals.health
    standAt(id, play.strikeReach('jab') - 0.1, 1.5)
    frames(240)
    const standing = play.npcOf(id)!.vitals.health
    expect(play.act('jab')).toBe(true)
    frames(90)
    expect(before).toBeGreaterThan(0)
    expect(play.npcOf(id)!.vitals.health).toBeLessThan(standing)
  }, 600000)
})
