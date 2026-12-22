import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { hipYawOf, turnBetween } from './support/hip-yaw'
import { roomPhysics } from './support/room-physics'

/**
 * The hips' heading across the end of a rise (owner, 2026-12-22: getting up turns the body over on the floor): the last frame on the floor and the first standing face the same way, for the
 * player (from its own eyes and from outside), a body standing about and a fighter of the bout; and from its own eyes the player ends looking where it looked before the fall.
 */
const open = () => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      knocked: (knock) => room.knockOutPlayer(knock),
      struck: (hit) => room.strikePlayer(hit),
      // as the page: the room's view turns with the rise (a getter: the room is there by then)
      get view() {
        return room.viewControl
      },
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, each?: () => boolean | void): number => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (each?.()) return i + 1
    }
    return count
  }
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
  }
  const bodyOf = (id: string): THREE.Object3D => room.scene.getObjectByName(`play-${id}`)!
  /** The camera's heading (radians) and how far up it looks (the y of its way). */
  const look = (): { yaw: number; tilt: number } => {
    const forward = room.camera.getWorldDirection(new THREE.Vector3())
    return { yaw: Math.atan2(-forward.x, -forward.z), tilt: forward.y }
  }
  return { room, play, frames, settle, bodyOf, look }
}

/** Frames `down` answers true, the hips' heading of `root` at the last of them and at the first after. */
const acrossTheRise = (run: ReturnType<typeof open>, root: () => THREE.Object3D, down: () => boolean, each?: () => void): { last: number; first: number; frames: number } => {
  let last = Number.NaN
  let first = Number.NaN
  const count = run.frames(3000, () => {
    each?.()
    const yaw = hipYawOf(root())
    if (down()) {
      last = yaw
      return false
    }
    first = yaw
    return true
  })
  expect(count).toBeLessThan(3000)
  return { last, first, frames: count }
}

/** The hips may differ by the stance taken standing (a guard is bladed), never by the turn over on the floor (90 or 180 degrees). */
const CONTINUOUS = (20 * Math.PI) / 180

describe('the hips keep their heading from the floor to the feet', () => {
  it.each(['first', 'third'] as const)('the player knocked out, seen in the %s person', async (mode) => {
    const run = open()
    const { room, play, frames, settle, look } = run
    play.enter()
    await settle()
    room.setCameraMode(mode)
    frames(30)
    const before = look().yaw
    for (let i = 0; i < 20 && !play.fallPlayer({ cause: 'knockout', direction: [0, -1] }); i++) {
      frames(10)
      await settle()
    }
    expect(play.playerDown).not.toBeNull()
    const seam = acrossTheRise(run, () => play.avatar!.root, () => play.playerDown !== null)
    expect(Math.abs(turnBetween(seam.last, seam.first))).toBeLessThan(CONTINUOUS)
    if (mode === 'first') {
      frames(2)
      expect(Math.abs(turnBetween(before, look().yaw))).toBeLessThan((3 * Math.PI) / 180)
    }
  }, 300_000)

  it('the player swept down from its own eyes: the view keeps looking up until the last part of the rise', async () => {
    const run = open()
    const { play, frames, settle, look } = run
    play.enter()
    await settle()
    // a step first: until the player moves the view is the one the area opened on, not the body's eyes
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    frames(20)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    frames(40)
    for (let i = 0; i < 20 && !play.fallPlayer({ cause: 'sweep', direction: [0, -1], outcome: 'complete' }); i++) {
      frames(10)
      await settle()
    }
    // the eyes are the body's (its height follows the body): what the room's knock holds is where they look, up and away while it lies
    let frame = 0
    let back = 0
    let highest = -Infinity
    const count = frames(3000, () => {
      frame++
      const tilt = look().tilt
      highest = Math.max(highest, tilt)
      if (!back && highest > 0.3 && tilt < highest - 0.15) back = frame
      return play.playerDown === null
    })
    expect(highest).toBeGreaterThan(0.3)
    // the room brings the view level in 0.6 s: with the body's last part, not while it is still on the floor
    expect(back).toBeGreaterThan(0)
    expect((count - back) / 60).toBeLessThan(1.2)
  }, 300_000)

  it.each(['average_f', 'tall_m'] as const)('a body standing about knocked out (%s)', async (id) => {
    const run = open()
    const { room, play, frames, settle, bodyOf } = run
    play.enter()
    await settle()
    const body = play.others.find((other) => other.id === id && !other.pair)!
    room.look([body.x + Math.sin(body.yaw) * 0.7, 1.6, body.z + Math.cos(body.yaw) * 0.7], [body.x, 1.3, body.z])
    frames(5)
    for (let i = 0; i < 40 && !play.npcOf(id)!.kick.down; i++) {
      play.fightVitals(id)!.state.health = 0.01
      play.act('jab')
      frames(45)
      await settle()
    }
    expect(play.npcOf(id)!.kick.down).not.toBeNull()
    const seam = acrossTheRise(run, () => bodyOf(id), () => play.npcOf(id)!.kick.down !== null)
    expect(Math.abs(turnBetween(seam.last, seam.first))).toBeLessThan(CONTINUOUS)
  }, 300_000)

  it('the fighter of the bout knocked out', async () => {
    const run = open()
    const { play, frames, settle, bodyOf } = run
    play.enter()
    await settle()
    expect(play.toggleBout()).toBe(true)
    frames(3000, () => play.bout?.stage === 'fighting')
    for (const fighter of play.bout!.fighters) play.fightVitals(fighter.id)!.state.health = 0.01
    let down: string | null = null
    frames(6000, () => {
      down = play.bout?.fighters.find((fighter) => fighter.phase === 'fall' || fighter.phase === 'out' || fighter.phase === 'rise')?.id ?? null
      return down !== null
    })
    expect(down).not.toBeNull()
    const phaseOf = (): string => play.bout?.fighters.find((fighter) => fighter.id === down)?.phase ?? 'gone'
    const seam = acrossTheRise(run, () => bodyOf(down!), () => phaseOf() === 'fall' || phaseOf() === 'out' || phaseOf() === 'rise')
    expect(Math.abs(turnBetween(seam.last, seam.first))).toBeLessThan(CONTINUOUS)
  }, 300_000)
})
