import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { CROWDED, rangeStepOf } from '../src/avatar/mannequin-npc'
import type { OwnBlow } from '../src/test-area/mannequin-play'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The fighting distance and the real guard (owner, 2026-12-19: "a distância de luta e a guarda real"): the bodies about keep their punching range (a fighter crowded inside `CROWDED` of it steps
 * back; its blows are thrown from inside the range band), two trunks never go into each other, the guard is a boxer's (the lead fist out in front of the face, the rear one at the cheek, the
 * hands apart, the elbows down) on the player and on the bodies about, and a raised guard stops the player's fist on the glove.
 */

type Vec = [number, number, number]
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
const distance = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
const TRUNK = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'] as const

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
  const standAt = (id: string, at: number, height = 1.4): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, height, body.z])
  }
  const squareUp = (id: string, at: number, height = 1.4): void => {
    standAt(id, 3.4, height)
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(40)
    standAt(id, at, height)
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  /** A body about's joints as drawn (world). */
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
  /** The player's joints as drawn (world). */
  const playerPoints = (joints: readonly string[], posed?: { readonly position: ArrayLike<number> }): Vec[] => {
    const me = avatar()
    const c = Math.cos(me.root.rotation.y)
    const s = Math.sin(me.root.rotation.y)
    return joints.map((joint) => {
      const j = me.skeleton.index.get(joint)! * 3
      const p = (posed ?? me.drawn).position
      return [me.root.position.x + p[j]! * c + p[j + 2]! * s, me.root.position.y + p[j + 1]!, me.root.position.z - p[j]! * s + p[j + 2]! * c]
    })
  }
  /** The nearest two trunk joints of the player and body `id` come, side to side over the floor, and what they may come to: the two chests' depth in front of the spine. */
  const trunkGap = (id: string): { gap: number; least: number } => {
    const mine = playerPoints(TRUNK)
    const theirs = npcPoints(id, TRUNK)
    let gap = Infinity
    for (const a of mine) for (const b of theirs) gap = Math.min(gap, Math.hypot(a[0] - b[0], a[2] - b[2]))
    return { gap, least: avatar().skeleton.measures.sections.torso.chest.front + play.npcOf(id)!.skeleton.measures.sections.torso.chest.front }
  }
  /**
   * The guard of a body as drawn, measured in the frame of the line from its eyes to `toward` (world): the lead (left) and rear fists ahead of the eyes, below them and across (+ the body's
   * left), and the elbows' and the shoulders' heights.
   */
  const guardShape = (points: Vec[], toward: Vec) => {
    const [eyeL, eyeR, lead, rear, elbowL, elbowR, shoulderL, shoulderR] = points as [Vec, Vec, Vec, Vec, Vec, Vec, Vec, Vec]
    const eye: Vec = [(eyeL[0] + eyeR[0]) / 2, (eyeL[1] + eyeR[1]) / 2, (eyeL[2] + eyeR[2]) / 2]
    const f = [toward[0] - eye[0], toward[2] - eye[2]]
    const n = Math.hypot(f[0]!, f[1]!)
    const ahead = [f[0]! / n, f[1]! / n]
    // the body's left, seen along the line: the forward turned a quarter to the left (+x of the body's own frame)
    const left = [ahead[1]!, -ahead[0]!]
    const along = (p: Vec): { ahead: number; across: number; below: number } => ({
      ahead: (p[0] - eye[0]) * ahead[0]! + (p[2] - eye[2]) * ahead[1]!,
      across: (p[0] - eye[0]) * left[0]! + (p[2] - eye[2]) * left[1]!,
      below: eye[1] - p[1],
    })
    return { lead: along(lead), rear: along(rear), elbows: [elbowL[1] - shoulderL[1], elbowR[1] - shoulderR[1]] }
  }
  const GUARD_JOINTS = ['eyeL', 'eyeR', 'middleMCPL', 'middleMCPR', 'elbowL', 'elbowR', 'shoulderL', 'shoulderR']
  /** Runs frames until body `id`'s next own blow reaches its contact (at most `limit`), keeping the least trunk gap seen. */
  const nextBlow = (id: string, limit: number, each?: () => void): { blow: OwnBlow; gap: { gap: number; least: number } } => {
    const was = play.npcOf(id)!.lastBlow
    let least = { gap: Infinity, least: 0 }
    let blow: OwnBlow | null = null
    frames(limit, () => {
      each?.()
      const gap = trunkGap(id)
      if (gap.gap < least.gap) least = gap
      const state = play.npcOf(id)!
      if (state.lastBlow !== was && state.lastBlow) blow = state.lastBlow
      return blow !== null
    })
    if (!blow) throw new Error(`${id} threw no blow in ${limit} frames`)
    return { blow, gap: least }
  }
  return { room, dom, play, frames, settle, bodyOf, standAt, squareUp, avatar, npcPoints, playerPoints, trunkGap, guardShape, nextBlow, GUARD_JOINTS }
}

describe('the fighting distance', () => {
  it('a fighter steps back only inside 70 % of its range, by the step that brings it nearest back to it, never more than a step', () => {
    expect(rangeStepOf(0.7, 0.9)).toBeNull()
    expect(rangeStepOf(0.64, 0.9)).toBeNull()
    expect(rangeStepOf(0.6, 0.9)).toBe('step:-30')
    expect(rangeStepOf(0.5, 0.9)).toBe('step:-30')
    expect(rangeStepOf(0.5, 0.74)).toBe('step:-20')
    expect(rangeStepOf(0.5, Number.NaN)).toBeNull()
  })

  it('a fighter throws its blows from inside its punching range band, and two trunks never go into each other through the exchange', async () => {
    const { play, frames, settle, squareUp, nextBlow } = open()
    play.enter()
    await settle()
    for (const id of ['average_f', 'tall_m', 'elder_m']) expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    for (const id of ['average_f', 'tall_m', 'elder_m']) {
      const range = play.npcOf(id)!.range
      expect(range, `${id}: its range is known once its clips are compiled`).not.toBeNull()
      // the player squares up at 85 % of the range: the fighter strikes from where it stands
      squareUp(id, 0.85 * range!.punching)
      const { blow, gap } = nextBlow(id, 400)
      console.log(`fight range: ${id} punching range ${cm(blow.range)}, ${blow.id} thrown from ${cm(blow.distance)} (${((blow.distance / blow.range) * 100).toFixed(0)} %): ${blow.outcome}, knuckles ${cm(blow.off)} from the aim; the trunks ${cm(gap.gap)} apart at the least (the chests ${cm(gap.least)})`)
      expect(blow.distance).toBeGreaterThanOrEqual(CROWDED * blow.range - 0.02)
      expect(blow.distance).toBeLessThanOrEqual(blow.range + 0.03)
      expect(blow.outcome).not.toBe('missed')
      expect(gap.gap).toBeGreaterThanOrEqual(gap.least)
      frames(200)
    }
  }, 400000)

  it('a fighter crowded inside 70 % of its range steps back to it, and the player cannot walk into its trunk', async () => {
    const { play, frames, settle, squareUp, bodyOf, trunkGap, room } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const range = play.npcOf(id)!.range!.punching
    const start = { x: bodyOf(id).x, z: bodyOf(id).z }
    // the player in guard 0.5 m from her (as near as the room lets it walk)
    squareUp(id, 0.5)
    let stepped = false
    let least = { gap: Infinity, least: 0 }
    frames(150, () => {
      if (play.npcOf(id)!.state === 'stepping') stepped = true
      const gap = trunkGap(id)
      if (gap.gap < least.gap) least = gap
    })
    const moved = Math.hypot(bodyOf(id).x - start.x, bodyOf(id).z - start.z)
    const now = play.npcOf(id)!.range!
    console.log(`fight range: crowded at 50.0 cm (range ${cm(range)}, ${CROWDED * 100} % is ${cm(CROWDED * range)}): stepped back ${stepped}, ${cm(moved)}, now ${cm(now.distance)} (${((now.distance / now.punching) * 100).toFixed(0)} %); the trunks ${cm(least.gap)} apart at the least (the chests ${cm(least.least)})`)
    expect(stepped).toBe(true)
    expect(now.distance).toBeGreaterThanOrEqual(CROWDED * now.punching - 0.02)
    expect(least.gap).toBeGreaterThanOrEqual(least.least)
    // walking straight at her: the room stops the player at the bodies' separation
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * 0.6, 1.6, body.z + Math.cos(body.yaw) * 0.6], [body.x, 1.4, body.z])
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    let nearest = Infinity
    frames(120, () => {
      const [x, , z] = room.playerPosition
      const b = bodyOf(id)
      nearest = Math.min(nearest, Math.hypot(x - b.x, z - b.z))
    })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    console.log(`fight range: walking at her, the player came to ${cm(nearest)} of her place`)
    expect(nearest).toBeGreaterThan(0.48)
  }, 300000)
})

describe('the real guard', () => {
  it('the guard of the player and of a body about: the lead fist out in front of the face, the rear one at the cheek, the hands apart, the elbows down', async () => {
    const { play, frames, settle, squareUp, avatar, npcPoints, playerPoints, guardShape, GUARD_JOINTS, dom, bodyOf } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'defensive')).toBe(true)
    frames(120)
    squareUp(id, 1.2)
    frames(40)
    // the player holds its guard (the right button) and she holds hers
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    frames(60)
    expect(avatar().fight.guarding).toBe(true)
    expect(play.npcOf(id)!.armed).toBeGreaterThan(0.85)
    const me = playerPoints(['eyeL'])[0]!
    const her = bodyOf(id)
    // the player's as the blows read it: from its own eyes the arms are drawn aside of the view (`mannequin-view-guard`)
    for (const [who, shape] of [
      ['player', guardShape(playerPoints(GUARD_JOINTS, avatar().guardDrawn), [her.x, me[1], her.z])],
      [id, guardShape(npcPoints(id, GUARD_JOINTS), me)],
    ] as const) {
      console.log(
        `guard: ${who} lead fist ${cm(shape.lead.ahead)} ahead of the eyes, ${cm(shape.lead.below)} below, ${cm(shape.lead.across)} to its left; rear fist ${cm(shape.rear.ahead)} ahead, ${cm(shape.rear.below)} below, ${cm(-shape.rear.across)} to its right; hands ${cm(shape.lead.across - shape.rear.across)} apart side to side; elbows ${cm(-shape.elbows[0]!)} and ${cm(-shape.elbows[1]!)} below the shoulders`,
      )
      expect(shape.lead.ahead, `${who}: the lead fist out in front of the face`).toBeGreaterThan(0.15)
      expect(shape.lead.below, `${who}: the lead fist at the eyes and the cheek`).toBeLessThan(0.08)
      expect(shape.lead.below).toBeGreaterThan(-0.05)
      expect(shape.rear.ahead, `${who}: the rear fist at the cheek`).toBeGreaterThan(-0.02)
      expect(shape.rear.ahead).toBeLessThan(0.12)
      expect(shape.rear.below).toBeGreaterThan(0.02)
      expect(shape.rear.below).toBeLessThan(0.12)
      expect(shape.lead.across - shape.rear.across, `${who}: the hands apart`).toBeGreaterThanOrEqual(0.12)
      for (const drop of shape.elbows) expect(drop, `${who}: the elbows below the shoulders`).toBeLessThan(-0.08)
    }
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }, 300000)

  it('a body with its guard up stops the player\'s jab on its glove: the fist on the guard, the face not reached', async () => {
    const { play, frames, settle, squareUp, standAt, avatar, npcPoints, playerPoints } = open()
    play.enter()
    await settle()
    // a defensive body: it holds its guard up for a player fighting near it and never strikes first (unless cornered)
    const id = 'elder_m'
    expect(play.cast(id, 'defensive')).toBe(true)
    frames(120)
    const reach = play.strikeReach('jab')
    // looking at the face: the guard covers the head, and a punch goes to the region under the aim
    const face = play.npcOf(id)!.skeleton.measures.eyeHeight - 0.05
    // from the edge of the player's reach (its jab does not get to the face, the body does not answer it) inward: the first jab that arrives arrives on the raised guard
    let found: { at: number; glove: number; face: number } | null = null
    for (let at = reach + 0.25; at >= reach - 0.15 && !found; at -= 0.03) {
      squareUp(id, at, face)
      frames(30)
      expect(play.npcOf(id)!.armed, 'the guard up').toBeGreaterThan(0.85)
      const before = { hits: play.fight.hits, stops: play.fight.guardStops, landed: play.fight.landed }
      expect(play.act('jab')).toBe(true)
      let shot: { glove: number; face: number } | null = null
      frames(90, () => {
        standAt(id, at, face)
        if (play.fight.hits > before.hits && !shot) {
          const knuckle = playerPoints(['middleMCPL'])[0]!
          const [wristR, knuckleR, wristL, knuckleL, eyeL, eyeR] = npcPoints(id, ['wristR', 'middleMCPR', 'wristL', 'middleMCPL', 'eyeL', 'eyeR'])
          const glove = Math.min(distance(knuckle, wristR!.map((v, k) => (v + knuckleR![k]!) / 2)), distance(knuckle, wristL!.map((v, k) => (v + knuckleL![k]!) / 2)))
          shot = { glove, face: distance(knuckle, eyeL!.map((v, k) => (v + eyeR![k]!) / 2)) }
        }
      })
      if (play.fight.hits > before.hits) {
        console.log(`guard block: jab from ${cm(at)} (reach ${cm(reach)}): guard stops ${play.fight.guardStops - before.stops}, landed ${play.fight.landed - before.landed}, the knuckles ${cm(shot!.glove)} from the middle of her nearest glove, ${cm(shot!.face)} from her eyes; hurt ${play.npcOf(id)!.hurt ?? 'none'}`)
        expect(play.fight.guardStops - before.stops).toBe(1)
        expect(play.fight.landed - before.landed).toBe(0)
        expect(play.npcOf(id)!.hurt).toBeNull()
        expect(shot!.glove).toBeLessThan(0.1)
        expect(shot!.face).toBeGreaterThan(shot!.glove)
        found = { at, ...shot! }
      }
      frames(150)
    }
    expect(found, 'a jab arrived').not.toBeNull()
    expect(avatar().fight.state).not.toBe('strike')
  }, 400000)
})
