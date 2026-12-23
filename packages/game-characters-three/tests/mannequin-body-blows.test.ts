import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import type { OwnBlow } from '../src/test-area/mannequin-play'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * Blows to the body in the play mode (owner, 2026-12-19: "golpes por baixo"): a fighter reads the player's guard (held high, it goes under it to the stomach or the ribs, then the other hand to the
 * face); the player's guard held while looking down drops to the trunk and stops a body blow on the forearm (and leaves the face open, which the body reads); the player's punches thrown looking
 * down go to the stomach or the ribs, a body that reads one drops its elbows over the trunk, and one that takes it folds forward over the stomach.
 */

type Vec = [number, number, number]
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`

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
  /** The player `at` metres in front of body `id`, its eyes at 1.6 m, looking at the point of the body `height` metres high (1.4: its chest, the view level enough for the high guard). */
  const standAt = (id: string, at: number, height = 1.4): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, height, body.z])
  }
  const squareUp = (id: string, at: number): void => {
    standAt(id, 3.4)
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(40)
    standAt(id, at)
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const guard = (on: boolean): void => {
    if (on) dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    else window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }
  const forwardY = (): number => new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion).y
  /** Frames until body `id`'s next own blow reaches its contact: what it came to, and where it went. */
  const nextBlow = (id: string, limit: number, each?: () => void): { blow: OwnBlow; frames: number } => {
    const was = play.npcOf(id)!.lastBlow
    let result: { blow: OwnBlow; frames: number } | null = null
    frames(limit, (i) => {
      each?.()
      const last = play.npcOf(id)!.lastBlow
      if (last && last !== was) {
        result = { blow: last, frames: i + 1 }
        return true
      }
      return false
    })
    if (!result) throw new Error(`${id} threw no blow in ${limit} frames`)
    return result
  }
  /** The angle of a slot of body `id`'s pose as drawn. */
  const shownAngle = (id: string, joint: string, axis: string): number => {
    const state = play.npcOf(id)!
    return play.shownPoseOf(id)![pure.poseSlot(state.skeleton, joint, axis)]!
  }
  /** The knuckles of the player's hand as drawn (world). */
  const playerKnuckle = (hand: 'L' | 'R'): Vec => {
    const me = avatar()
    const j = me.skeleton.index.get(`middleMCP${hand}`)! * 3
    const p = me.drawn.position
    const c = Math.cos(me.root.rotation.y)
    const s = Math.sin(me.root.rotation.y)
    return [me.root.position.x + p[j]! * c + p[j + 2]! * s, me.root.position.y + p[j + 1]!, me.root.position.z - p[j]! * s + p[j + 2]! * c]
  }
  /** A point of body `id`'s trunk: the stomach's front as it is drawn (world). */
  const stomachOf = (id: string): Vec => {
    const state = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
    const out = new Float64Array(6)
    pure.bodyBlowPointOf(pure.interaction.bodyShellOf(state.skeleton), posed, 'stomach', 1, 0, out)
    const body = bodyOf(id)
    return [body.x + out[0]! * Math.cos(body.yaw) + out[2]! * Math.sin(body.yaw), out[1]!, body.z - out[0]! * Math.sin(body.yaw) + out[2]! * Math.cos(body.yaw)]
  }
  return { room, play, frames, settle, bodyOf, standAt, squareUp, avatar, guard, forwardY, nextBlow, shownAngle, playerKnuckle, stomachOf }
}

describe('blows to the body', () => {
  it('a fighter reads the player\'s high guard: a blow to the face tests it, then it goes under it to the stomach, the blow lands and folds the view down; then the other hand to the face', async () => {
    const { play, frames, settle, standAt, avatar, guard, forwardY, nextBlow, room } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    // the first-person view: the blow to the stomach takes it down
    room.setCameraMode('first')
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    standAt(id, near)
    frames(30)
    guard(true)
    frames(30)
    expect(avatar().guardLevel).toBe('high')
    // the guard is tested first: a blow to the face, stopped on the glove; then she reads it and goes to the body
    expect(play.npcOf(id)!.read).toMatchObject({ guard: 'high', next: 'head' })
    const test = nextBlow(id, 300, () => standAt(id, near))
    expect(test.blow.target).toBe('head')
    expect(test.blow.outcome).toBe('blocked')
    expect(play.npcOf(id)!.read).toMatchObject({ guard: 'high', faceBlocked: 1, next: 'body' })
    let level = 0
    let lowest = 0
    const body = nextBlow(id, 300, () => {
      standAt(id, near)
      level = forwardY()
    })
    frames(10, () => void (lowest = Math.min(lowest, forwardY() - level)))
    const hit = room.playerHits.last
    console.log(
      `body blows: ${body.blow.id} at the player's ${body.blow.target} under its high guard: ${body.blow.outcome}, knuckles ${cm(body.blow.off)} from the point; the player hurt at ${avatar().hurt?.place ?? 'none'}, the view dipped ${((Math.asin(Math.min(1, -lowest)) * 180) / Math.PI).toFixed(2)} degrees`,
    )
    expect(body.blow.kind).toBe('lead')
    expect(body.blow.target).toBe('stomach')
    expect(body.blow.outcome).toBe('landed')
    expect(body.blow.off).toBeLessThan(0.03)
    expect(hit?.place).toBe('stomach')
    expect(hit?.fold).toBe(true)
    expect(avatar().hurt?.place).toBe('stomach')
    expect(lowest).toBeLessThan(-0.04)
    expect(play.fight.bodyAttacks).toBe(1)
    // the combination: the other hand to the face, right after
    const face = nextBlow(id, 90, () => standAt(id, near))
    console.log(`body blows: then ${face.blow.id} to the ${face.blow.target} ${(face.frames / 60).toFixed(2)} s after: ${face.blow.outcome} (knuckles ${cm(face.blow.off)} from the face, from ${cm(face.blow.distance)}, punching range ${cm(face.blow.range)}); combinations ${play.fight.combos}`)
    expect(face.blow.target).toBe('head')
    expect(face.blow.id).toBe('punch_right')
    expect(play.fight.combos).toBe(1)
    guard(false)
  }, 300000)

  it('the guard held looking down drops to the trunk and stops a body blow on the forearm; it leaves the face open, and the body reads it', async () => {
    const { play, frames, settle, standAt, avatar, guard, nextBlow, room } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    standAt(id, near)
    frames(30)
    guard(true)
    // she tests the high guard with a blow to the face, then throws to the body; the player sees it come and drops its guard (it looks down at her stomach)
    const started = frames(600, () => {
      standAt(id, near)
      return (play.npcOf(id)!.striking?.target ?? 'head') !== 'head'
    })
    expect(started).toBeLessThan(600)
    standAt(id, near, 0.9)
    const blocked = nextBlow(id, 60, () => standAt(id, near, 0.9))
    console.log(
      `body blows: ${blocked.blow.id} to the ${blocked.blow.target} on the low guard: ${blocked.blow.outcome}, knuckles ${cm(blocked.blow.off)} from the forearm point; the guard ${avatar().guardLevel}, ${(avatar().lowGuard * 100).toFixed(0)} % down`,
    )
    expect(avatar().guardLevel).toBe('low')
    expect(avatar().lowGuard).toBeGreaterThan(0.6)
    expect(blocked.blow.target).not.toBe('head')
    expect(blocked.blow.outcome).toBe('blocked')
    expect(blocked.blow.off).toBeLessThan(0.03)
    expect(room.playerHits.count).toBe(0)
    expect(play.fight.guarded).toBeGreaterThanOrEqual(1)
    // the low guard leaves the face open: she reads it and her next blow goes to the head
    frames(30, () => standAt(id, near, 0.9))
    expect(play.npcOf(id)!.read).toMatchObject({ guard: 'low', next: 'head' })
    guard(false)
  }, 300000)

  it('the player\'s punches thrown looking down go to the stomach: an untrained body folds over it, a fighter that reads it drops its elbows and the fist stops on its forearm', async () => {
    const { play, frames, settle, standAt, squareUp, avatar, shownAngle, playerKnuckle, stomachOf } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    // at the stomach itself (`standAt` looks at the body's axis: the line meets its front 8 cm higher): lower, the player goes down for the hips (`mannequin-punch-stoop.test.ts`)
    standAt(id, near, stomachOf(id)[1] - 0.08)
    frames(30)
    const before = { landed: play.fight.bodyLanded, hits: play.fight.hits }
    expect(play.act('jab')).toBe(true)
    let off = Infinity
    frames(60, () => {
      if (play.fight.bodyLanded > before.landed) {
        off = Math.hypot(...playerKnuckle(avatar().aimed?.hand ?? 'L').map((v, k) => v - stomachOf(id)[k]!))
        return true
      }
      return false
    })
    let fold = 0
    frames(40, () => void (fold = Math.max(fold, shownAngle(id, 'lumbar', 'flexion'))))
    const state = play.npcOf(id)!
    console.log(`body blows: the player's jab looking down: ${play.fight.bodyLanded - before.landed} to the body, the knuckles ${cm(off)} from her stomach; she folds to ${fold.toFixed(1)} degrees of lumbar flexion, her hand ${state.handError === null ? 'none' : cm(state.handError)} from the place`)
    expect(play.fight.bodyLanded - before.landed).toBe(1)
    expect(off).toBeLessThan(0.06)
    expect(fold).toBeGreaterThan(10)
    expect(state.hurt?.joint).toBe('lumbar')
    frames(300)
    // a fighter that sees the body blow come drops its elbows: the fist stops on its forearm
    const fighter = 'tall_m'
    expect(play.cast(fighter, 'fighter', 'block')).toBe(true)
    frames(60)
    squareUp(fighter, near)
    frames(20)
    standAt(fighter, near, stomachOf(fighter)[1] - 0.08)
    frames(10)
    const stops = play.fight.lowStops
    const landed = play.fight.bodyLanded
    expect(play.act('jab')).toBe(true)
    let low = 0
    frames(60, () => {
      low = Math.max(low, play.npcOf(fighter)!.low)
      return play.fight.lowStops > stops || play.fight.bodyLanded > landed
    })
    console.log(`body blows: the jab looking down at a fighter: low-guard stops ${play.fight.lowStops - stops}, landed ${play.fight.bodyLanded - landed}; its low guard reached ${(low * 100).toFixed(0)} %, the fist ${cm(avatar().aimed?.shortBy ?? 0)} short of the forearm`)
    expect(play.fight.lowStops - stops).toBe(1)
    expect(play.fight.bodyLanded - landed).toBe(0)
    expect(low).toBeGreaterThan(0.8)
  }, 300000)
})
