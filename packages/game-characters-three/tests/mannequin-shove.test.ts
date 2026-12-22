import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

/**
 * Shoves in the play mode (owner, 2026-12-20: "tecla nova de empurrar e a queda por empurrão"): the player's shove (Shift + left click, `play.shove`) makes the body in front stumble back in real steps,
 * stand firm or go down with the hands out, by its energy and how the body stands; a fighter pressed against the player pushes it away, and the player stumbles or falls the same way.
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
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const forwardY = (): number => new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion).y
  const guard = (on: boolean): void => {
    if (on) dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    else window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }
  const shownAngle = (id: string, joint: string, axis: string): number => {
    const state = play.npcOf(id)!
    return play.shownPoseOf(id)![pure.poseSlot(state.skeleton, joint, axis)]!
  }
  /** The height of body `id`'s pelvis as drawn (metres). */
  const pelvisOf = (id: string): number => {
    const mannequin = room.scene.getObjectByName(`play-${id}`)
    const pelvis = mannequin?.getObjectByName('pelvis')
    return pelvis ? pelvis.getWorldPosition(new THREE.Vector3()).y : NaN
  }
  return { room, dom, play, frames, settle, bodyOf, standAt, avatar, guard, shownAngle, pelvisOf, forwardY }
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z)

// the play mode's solves once for the file, outside every test's own time (support/warm-play.ts)
beforeAll(warmPlay, WARM_PLAY_MS)

describe('shoves in the play mode', () => {
  it('a weak shove makes a body at ease stumble back in steps and stay on its feet; the key is Shift + left click', async () => {
    const { play, frames, settle, bodyOf, standAt, dom } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    await settle()
    frames(30)
    standAt(id, 0.8, 0.9)
    frames(10)
    const before = { ...bodyOf(id) }
    // the room's own click is not the shove: only Shift + the left button is
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))
    expect(play.shoves.thrown).toBe(0)
    window.dispatchEvent(new MouseEvent('mousedown', { button: 0, shiftKey: true, bubbles: true }))
    expect(play.shoves.thrown).toBe(1)
    play.setKickRoll(null)
    let stepped = false
    frames(240, () => void (stepped ||= play.shovedOf(id)?.stepping ?? false))
    const pushed = distance(bodyOf(id), before)
    console.log(`shove: weak shove on ${id}: landed ${play.shoves.landed}, staggered ${play.shoves.staggered}, felled ${play.shoves.felled}, pushed ${(pushed * 100).toFixed(0)} cm, stepped ${stepped}`)
    expect(play.shoves.landed).toBe(1)
    expect(stepped).toBe(true)
    expect(pushed).toBeGreaterThan(0.1)
    expect(play.npcOf(id)!.kick.down).toBeNull()
  }, 120000)

  it('a shove of 40 N s stumbles an elderly body 1 step back; a strong one (120 N s) puts it down with the hands taking the fall, and it gets up', async () => {
    const { play, frames, settle, bodyOf, standAt, pelvisOf } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    await settle()
    frames(30)
    standAt(id, 0.8, 0.9)
    // the first shove (a touch) asks for the fall's clips off the frame: wait for them
    expect(play.shove({ impulse: 1 })).toBe(true)
    frames(60)
    await settle()
    expect(play.npcOf(id)!.kick.fallReady).toBe(true)
    standAt(id, 0.8, 0.9)
    frames(60)
    const before = { ...bodyOf(id) }
    expect(play.shove({ impulse: 40 })).toBe(true)
    let seen: ReturnType<typeof play.shovedOf> = null
    const stumbled = frames(90, () => {
      seen = play.shovedOf(id) ?? seen
      return false
    })
    expect(stumbled).toBe(90)
    console.log(`shove: 40 N s: ${JSON.stringify(seen)}, moved ${(distance(bodyOf(id), before) * 100).toFixed(0)} cm`)
    expect(seen).toMatchObject({ kind: 'stagger', steps: 1 })
    expect(distance(bodyOf(id), before)).toBeGreaterThan(0.1)
    expect(play.npcOf(id)!.kick.down).toBeNull()
    // wait for it to settle, face it again and shove hard
    frames(120)
    standAt(id, 0.8, 0.9)
    frames(30)
    const standing = pelvisOf(id)
    expect(play.shove({ impulse: 120 })).toBe(true)
    const phases = new Set<string>()
    const fell = frames(60, () => {
      const down = play.npcOf(id)!.kick.down
      if (down) phases.add(down)
      return down === 'fall'
    })
    expect(fell).toBeLessThan(60)
    expect(play.shoves.felled).toBe(1)
    const low = frames(60, () => pelvisOf(id) < 0.45 * play.npcOf(id)!.skeleton.measures.stature)
    console.log(`shove: 120 N s: down in ${(fell / 60).toFixed(2)} s, pelvis under 45% of the stature ${(low / 60).toFixed(2)} s into the fall (standing ${standing.toFixed(2)} m)`)
    expect(low).toBeLessThan(60)
    const up = frames(900, () => {
      const down = play.npcOf(id)!.kick.down
      if (down) phases.add(down)
      return down === null
    })
    expect(up).toBeLessThan(900)
    expect([...phases]).toEqual(expect.arrayContaining(['fall', 'lie', 'rise']))
    frames(30)
    expect(pelvisOf(id)).toBeGreaterThan(0.85 * standing)
  }, 300000)

  it('a body in guard stands firm against a weak shove: no step, it sways and stays', async () => {
    const { play, frames, settle, bodyOf, standAt, guard } = open()
    play.enter()
    await settle()
    const id = 'tall_m'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    await settle()
    frames(30)
    standAt(id, 0.8, 0.9)
    guard(true)
    frames(10)
    guard(false)
    const before = { ...bodyOf(id) }
    // the guard is up (it saw the player square up): a light push
    expect(play.shove({ impulse: 20 })).toBe(true)
    let seen: ReturnType<typeof play.shovedOf> = null
    frames(90, () => void (seen = play.shovedOf(id) ?? seen))
    console.log(`shove: light shove on a body in guard: ${JSON.stringify(seen)}, moved ${(distance(bodyOf(id), before) * 100).toFixed(1)} cm`)
    expect(seen).toMatchObject({ kind: 'resist', steps: 0 })
    expect(distance(bodyOf(id), before)).toBeLessThan(0.05)
    expect(play.shoves.resisted).toBe(1)
  }, 120000)

  it('a fighter pressed against the player (under 0.6 m) pushes it away; the player stumbles in steps or goes down', async () => {
    const { play, frames, settle, standAt, avatar, guard } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    await settle()
    frames(60)
    standAt(id, 0.5, 1.2)
    guard(true)
    play.setKickRoll(() => 0.01)
    let pushed = false
    frames(900, () => {
      standAt(id, 0.5, 1.2)
      pushed = play.shoves.byNpc > 0
      return pushed
    })
    expect(pushed).toBe(true)
    const outcomes: string[] = []
    frames(240, () => {
      if (play.playerStumble) outcomes.push('stumble')
      if (play.playerDown) outcomes.push(play.playerDown)
      return false
    })
    console.log(`shove: ${id} pressed against the player pushed it ${play.shoves.byNpc} time(s): player stumbled ${play.shoves.playerStaggered}, held ${play.shoves.playerResisted}, felled ${play.shoves.playerFelled}; ${[...new Set(outcomes)].join(', ')}`)
    expect(play.shoves.atPlayer).toBeGreaterThanOrEqual(1)
    expect(play.shoves.playerStaggered + play.shoves.playerResisted + play.shoves.playerFelled).toBe(play.shoves.atPlayer)
    expect(avatar()).toBeDefined()
  }, 300000)
})
