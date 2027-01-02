import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { fightMoveOf } from '../src/avatar/mannequin-avatar'
import { castingOf } from '../src/avatar/mannequin-npc'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * Right-handed and left-handed fighters (owner, 2026-12-20: "lutadores destros e canhotos de verdade"): the cast is stable and about one body in nine is left-handed; a left-handed player (Shift+H) stands
 * with the right fist and foot ahead, jabs with the right hand, crosses with the left and kicks with the left leg behind; a left-handed body about strikes with its right hand and its fist lands on the
 * player's face; the right-handed player's jab on a left-handed body's raised guard stops on the glove, and the left-handed player's on a right-handed body's.
 */
type Vec = [number, number, number]
const distance = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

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
  /** The player `at` metres in front of body `id`, looking at its face: a punch goes to the region under the aim. */
  const standAt = (id: string, at: number): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, play.npcOf(id)!.skeleton.measures.eyeHeight - 0.05, body.z])
  }
  const squareUp = (id: string, at: number): void => {
    standAt(id, 3.4)
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(40)
    standAt(id, at)
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const npcPoints = (id: string, joints: readonly string[]): Vec[] => {
    const state = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
    const body = bodyOf(id)
    return joints.map((joint) => {
      const j = state.skeleton.index.get(joint)! * 3
      const p = posed.position
      return [body.x + p[j]! * Math.cos(body.yaw) + p[j + 2]! * Math.sin(body.yaw), p[j + 1]!, body.z - p[j]! * Math.sin(body.yaw) + p[j + 2]! * Math.cos(body.yaw)]
    })
  }
  const playerPoints = (joints: readonly string[]): Vec[] => {
    const me = avatar()
    const c = Math.cos(me.root.rotation.y)
    const s = Math.sin(me.root.rotation.y)
    return joints.map((joint) => {
      const j = me.skeleton.index.get(joint)! * 3
      const p = me.drawn.position
      return [me.root.position.x + p[j]! * c + p[j + 2]! * s, me.root.position.y + p[j + 1]!, me.root.position.z - p[j]! * s + p[j + 2]! * c]
    })
  }
  return { room, play, frames, settle, bodyOf, standAt, squareUp, avatar, npcPoints, playerPoints }
}

describe('the cast of the bodies about', () => {
  it('is the same for the same body and about one in nine left-handed; a body cast left-handed leads with its right', () => {
    const casts = Array.from({ length: 3000 }, (_, k) => castingOf(`body_${k}`))
    expect(casts.map((cast) => cast.lead)).toEqual(Array.from({ length: 3000 }, (_, k) => castingOf(`body_${k}`).lead))
    const share = casts.filter((cast) => cast.lead === 'R').length / casts.length
    expect(share).toBeGreaterThan(0.08)
    expect(share).toBeLessThan(0.14)
    expect(castingOf('body_1', 0, 1).lead).toBe('R')
    expect(castingOf('body_1', 0, 0).lead).toBe('L')
  })
  it('the named bodies of the area are right-handed, whatever the sort', () => {
    for (const id of ['average_f', 'child', 'elder_m', 'tall_m', 'strong_m']) for (const seed of [0, 1, 2, 3]) expect(castingOf(id, seed, 1).lead, id).toBe('L')
  })
  it('the room\'s punch with the lead hand is the jab: the left hand orthodox, the right hand southpaw', () => {
    expect(fightMoveOf('punch_right', { hand: 'left' })).toBe('jab')
    expect(fightMoveOf('punch_right', { hand: 'right' })).toBe('punch_right')
    expect(fightMoveOf('punch_right', { hand: 'right' }, 'R')).toBe('jab')
    expect(fightMoveOf('punch_right', { hand: 'left' }, 'R')).toBe('punch_right')
  })
})

describe('a left-handed player', () => {
  it('stands with the right fist and foot ahead, jabs with the right hand, crosses with the left, and kicks with the left leg behind', async () => {
    const { room, play, frames, settle, avatar } = open()
    play.enter()
    await settle()
    expect(play.handedness).toBe('right')
    frames(20)
    expect(avatar().fight.fistOf('jab')!.hand).toBe('L')
    play.setHandedness('left')
    expect(play.handedness).toBe('left')
    frames(200)
    await (async () => {
      const ready = play.ready()
      frames(1)
      await ready
    })()
    frames(60)
    expect(avatar().fight.fistOf('jab')!.hand).toBe('R')
    expect(avatar().fight.fistOf('punch_right')!.hand).toBe('L')
    expect(avatar().fight.fistOf('hook')!.hand).toBe('R')
    // the guard: the right fist out in front of the left, the right foot ahead (seen from outside: the first person draws both fists wide of the view)
    room.setCameraMode('third')
    expect(play.act('jab')).toBe(true)
    frames(90)
    // the body's own frame (+z ahead): the right wrist and the right ankle ahead of the left ones
    const at = (joint: string): number => avatar().drawn.position[avatar().skeleton.index.get(joint)! * 3 + 2]!
    expect(at('wristR') - at('wristL')).toBeGreaterThan(0.03)
    expect(at('ankleR') - at('ankleL')).toBeGreaterThan(0.1)
    // the kicks: the rear leg is the left one, the lead leg the right one
    room.setCameraMode('first')
    frames(240)
    expect(play.kick('front')).toBe(true)
    expect(pure.kickOfClip(avatar().fight.strike!)?.side).toBe('L')
    frames(240)
    expect(play.kick('front', true)).toBe(true)
    expect(pure.kickOfClip(avatar().fight.strike!)?.side).toBe('R')
  }, 300000)
})

describe('a left-handed body about', () => {
  it('strikes with its right hand, and its fist lands within 3 cm of the player\'s face', async () => {
    const { play, frames, settle, standAt, squareUp } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block', 'left')).toBe(true)
    expect(play.npcOf(id)!.leadSide).toBe('R')
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    standAt(id, near)
    frames(30)
    squareUp(id, near)
    const struck = frames(400, () => play.npcOf(id)!.striking !== null)
    expect(struck).toBeLessThan(400)
    const striking = play.npcOf(id)!.striking!
    // a lead blow of a southpaw is thrown with its right hand
    expect(striking.hand).toBe(striking.id === 'punch_right' ? 'L' : 'R')
    const was = play.npcOf(id)!.lastBlow
    frames(120, () => play.npcOf(id)!.lastBlow !== was && play.npcOf(id)!.lastBlow !== null)
    expect(play.npcOf(id)!.lastBlow?.outcome).toBe('landed')
    expect(play.npcOf(id)!.lastBlow!.off).toBeLessThan(0.03)
  }, 300000)

  it.each([
    ['a right-handed player', 'right', 'left'],
    ['a left-handed player', 'left', 'right'],
  ] as const)('%s: its jab on the raised guard of the body of the other hand stops on the glove', async (_who, player, body) => {
    const { play, frames, settle, squareUp, standAt, npcPoints, playerPoints } = open()
    play.enter()
    await settle()
    play.setHandedness(player)
    const id = 'elder_m'
    expect(play.cast(id, 'defensive', undefined, body)).toBe(true)
    frames(200)
    await (async () => {
      const ready = play.ready()
      frames(1)
      await ready
    })()
    frames(120)
    const reach = play.strikeReach('jab')
    const hand = pure.leadOfHandedness(player)
    let found: { glove: number; face: number } | null = null
    for (let at = reach + 0.25; at >= reach - 0.15 && !found; at -= 0.03) {
      squareUp(id, at)
      frames(30)
      const before = { hits: play.fight.hits, stops: play.fight.guardStops, landed: play.fight.landed }
      expect(play.act('jab')).toBe(true)
      let shot: { glove: number; face: number } | null = null
      frames(90, () => {
        standAt(id, at)
        if (play.fight.hits > before.hits && !shot) {
          const knuckle = playerPoints([`middleMCP${hand}`])[0]!
          const [wristR, knuckleR, wristL, knuckleL, eyeL, eyeR] = npcPoints(id, ['wristR', 'middleMCPR', 'wristL', 'middleMCPL', 'eyeL', 'eyeR'])
          const glove = Math.min(distance(knuckle, wristR!.map((v, k) => (v + knuckleR![k]!) / 2)), distance(knuckle, wristL!.map((v, k) => (v + knuckleL![k]!) / 2)))
          shot = { glove, face: distance(knuckle, eyeL!.map((v, k) => (v + eyeR![k]!) / 2)) }
        }
      })
      if (play.fight.hits > before.hits) {
        expect(play.fight.guardStops - before.stops).toBe(1)
        expect(play.fight.landed - before.landed).toBe(0)
        expect(shot!.glove).toBeLessThan(0.1)
        expect(shot!.face).toBeGreaterThan(shot!.glove)
        found = shot
      }
      frames(150)
    }
    expect(found, 'a jab arrived').not.toBeNull()
  }, 400000)
})
