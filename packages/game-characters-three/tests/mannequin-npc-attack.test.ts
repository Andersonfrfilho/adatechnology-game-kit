import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { LEAD_WAIT, STEP_IN } from '../src/test-area/mannequin-npc'
import type { OwnBlow } from '../src/test-area/mannequin-play'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The bodies about strike the player too (owner, 2026-12-19: "eu não vi o NPC me dando murro também"): a fighter near a player in guard strikes first, every 1.5 to 3 s, aimed at the player's face
 * by the player's own arm aiming; the blow lands only if the knuckles get to the face (3 cm), the player feels it (the view jolts, the body flinches, it is counted); the player's guard (the right
 * button with bare hands) stops the fist on its glove; walking up to a body stays peaceful, and an untrained body never strikes.
 */

type Vec = [number, number, number]
const fmt = (m: number): string => `${(m * 100).toFixed(1)} cm`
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
  const standAt = (id: string, at: number): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, 1.4, body.z])
  }
  /** The player squares up: a jab in the air out of the body's reach (the guard held after it, `GUARD_HOLD`), then `at` metres in front of it. */
  const squareUp = (id: string, at: number): void => {
    standAt(id, 3.4)
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(40)
    standAt(id, at)
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  /** The knuckles of body `id`'s hand as drawn now (world). */
  const knuckleOf = (id: string, hand: 'L' | 'R'): Vec => {
    const state = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
    const j = state.skeleton.index.get(`middleMCP${hand}`)! * 3
    const body = bodyOf(id)
    const p = posed.position
    return [body.x + p[j]! * Math.cos(body.yaw) + p[j + 2]! * Math.sin(body.yaw), p[j + 1]!, body.z - p[j]! * Math.sin(body.yaw) + p[j + 2]! * Math.cos(body.yaw)]
  }
  /** A point of the player's body as drawn (its frame) carried to the world. */
  const playerWorld = (p: ArrayLike<number>): Vec => {
    const root = avatar().root
    const c = Math.cos(root.rotation.y)
    const s = Math.sin(root.rotation.y)
    return [root.position.x + p[0]! * c + p[2]! * s, root.position.y + p[1]!, root.position.z - p[0]! * s + p[2]! * c]
  }
  /** Where the duel's staging lands body `id`'s strike on the player's face as the player is drawn now (world), measured here on its own. */
  const faceOf = (id: string, strike: string, hand: 'L' | 'R'): Vec => {
    const state = play.npcOf(id)!
    const me = avatar()
    const outward = hand === 'R' ? -1 : 1
    const yaw = bodyOf(id).yaw
    const side = Math.sign(outward * Math.cos(yaw) * Math.cos(me.root.rotation.y) + outward * Math.sin(yaw) * Math.sin(me.root.rotation.y)) || 1
    const out = new Float64Array(6)
    pure.interaction.strikeLandingOf(state.skeleton, pure.interaction.bodyShellOf(me.skeleton), me.drawn, pure.interaction.strikeKindOf(strike)!.target, side, pure.interaction.strikeSkinOf(state.skeleton), out)
    return playerWorld(out)
  }
  /** The glove of the player's hand `hand` (the middle of its wrist and its knuckles, world). */
  const gloveOf = (hand: 'L' | 'R'): Vec => {
    const me = avatar()
    const p = me.drawn.position
    const a = me.skeleton.index.get(`wrist${hand}`)! * 3
    const b = me.skeleton.index.get(`middleMCP${hand}`)! * 3
    return playerWorld([(p[a]! + p[b]!) / 2, (p[a + 1]! + p[b + 1]!) / 2, (p[a + 2]! + p[b + 2]!) / 2])
  }
  /**
   * Runs frames until body `id`'s next own blow reaches its contact (at most `limit`): what it came to, the knuckles and the player's face and glove where they were at that frame, the seconds
   * it took, the most the view jolted over the frames after.
   */
  const nextBlow = (id: string, limit: number, each?: () => void) => {
    const was = play.npcOf(id)!.lastBlow
    type Shot = { blow: OwnBlow; knuckle: Vec; face: Vec; glove: Vec; frames: number; hand: 'L' | 'R' }
    const shot: { value: Shot | null } = { value: null }
    let hand: 'L' | 'R' = 'R'
    let strike = ''
    const used = frames(limit, (i) => {
      each?.()
      const state = play.npcOf(id)!
      if (state.striking) {
        hand = state.striking.hand
        strike = state.striking.id
      }
      if (state.lastBlow !== was && state.lastBlow) {
        shot.value = { blow: state.lastBlow, knuckle: knuckleOf(id, hand), face: faceOf(id, strike, hand), glove: gloveOf(hand === 'R' ? 'L' : 'R'), frames: i + 1, hand }
        return true
      }
      return false
    })
    if (!shot.value) throw new Error(`${id} threw no blow in ${limit} frames (${used})`)
    let jolt = 0
    frames(12, () => void (jolt = Math.max(jolt, room.playerHits.jolt)))
    return { ...shot.value, jolt }
  }
  return { room, dom, play, frames, settle, bodyOf, standAt, squareUp, avatar, nextBlow }
}

describe('the bodies about strike the player', () => {
  it('a fighter strikes first only at a player in guard near it, after 1.5 to 3 s; walking up to it stays peaceful; an untrained body never strikes', async () => {
    const { play, frames, settle, standAt, squareUp, room } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    expect(play.cast('child', 'untrained')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    // walking up to her and standing there: no blow, for seven seconds
    standAt(id, near)
    frames(420, () => void expect(play.npcOf(id)!.striking).toBeNull())
    expect(play.fight.attacks).toBe(0)
    expect(room.playerHits.count).toBe(0)
    // in guard near her: she strikes first, after her wait
    squareUp(id, near)
    const wait = play.npcOf(id)!.leadWait
    const after = frames(300, () => play.npcOf(id)!.striking !== null)
    console.log(`npc attack: the fighter struck first ${(after / 60).toFixed(2)} s after the player came near in guard (her wait ${wait.toFixed(2)} s): ${play.npcOf(id)!.striking?.id}`)
    expect(play.npcOf(id)!.striking).not.toBeNull()
    expect(play.npcOf(id)!.striking!.kind).toBe('lead')
    expect(after / 60).toBeGreaterThanOrEqual(LEAD_WAIT.min - 0.05)
    expect(after / 60).toBeLessThanOrEqual(LEAD_WAIT.max + 0.3)
    expect(play.fight.attacks).toBe(1)
    frames(120)
    // the child, untrained: the player in guard in front of it for five seconds, no blow
    squareUp('child', 0.6)
    frames(300, () => void expect(play.npcOf('child')!.striking).toBeNull())
    expect(play.npcOf('child')!.lastBlow).toBeNull()
  }, 300000)

  it('her fist lands within 3 cm of the player\'s face in reach: the view jolts, the body flinches, the blow is counted; a player who steps back as it comes is missed', async () => {
    const { play, frames, settle, squareUp, standAt, room, avatar, nextBlow } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    squareUp(id, near)
    const landed = nextBlow(id, 300)
    const off = distance(landed.knuckle, landed.face)
    console.log(`npc attack: ${landed.blow.id} at ${near.toFixed(2)} m: ${landed.blow.outcome}, knuckles ${fmt(off)} from the player's face (the area's own measure ${fmt(landed.blow.off)}), the view jolted ${landed.jolt.toFixed(2)} degrees, hurt ${avatar().hurt?.place ?? 'none'}`)
    expect(landed.blow.outcome).toBe('landed')
    expect(off).toBeLessThan(0.03)
    expect(room.playerHits.count).toBe(1)
    expect(play.fight.taken).toBe(1)
    expect(landed.jolt).toBeGreaterThan(2.9)
    expect(avatar().hurt).not.toBeNull()
    expect(play.status).toContain('golpes levados: 1')
    frames(240)
    // the player steps back 40 cm as her fist comes: it goes where the face was and stops short
    squareUp(id, near)
    frames(300, () => play.npcOf(id)!.striking !== null)
    expect(play.npcOf(id)!.striking).not.toBeNull()
    standAt(id, near + 0.4)
    const missed = nextBlow(id, 60)
    const short = distance(missed.knuckle, missed.face)
    console.log(`npc attack: the player stepped back 40 cm: ${missed.blow.outcome}, knuckles ${fmt(short)} from the face`)
    expect(missed.blow.outcome).toBe('missed')
    expect(short).toBeGreaterThan(0.1)
    expect(room.playerHits.count).toBe(1)
    expect(play.fight.missed).toBe(1)
  }, 300000)

  it('the player\'s guard (the right button, bare hands) stops her fist on the player\'s glove: no blow taken', async () => {
    const { play, frames, settle, standAt, room, avatar, nextBlow, dom } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    standAt(id, near)
    frames(30)
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    frames(30)
    expect(avatar().fight.guarding).toBe(true)
    expect(avatar().fight.state).toBe('guard')
    const blocked = nextBlow(id, 300, () => standAt(id, near))
    const onGlove = distance(blocked.knuckle, blocked.glove)
    console.log(`npc attack: ${blocked.blow.id} on the player's guard: ${blocked.blow.outcome}, knuckles ${fmt(blocked.blow.off)} from the guard point, ${fmt(onGlove)} from the glove's middle, ${fmt(distance(blocked.knuckle, blocked.face))} from the face (the glove ${fmt(distance(blocked.glove, blocked.face))} from it)`)
    expect(blocked.blow.outcome).toBe('blocked')
    expect(blocked.blow.off).toBeLessThan(0.03)
    expect(onGlove).toBeLessThan(0.1)
    expect(distance(blocked.knuckle, blocked.face)).toBeGreaterThan(distance(blocked.glove, blocked.face) - 0.03)
    expect(room.playerHits.count).toBe(0)
    expect(play.fight.taken).toBe(0)
    expect(play.fight.guarded).toBe(1)
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
    frames(60)
    expect(avatar().fight.guarding).toBe(false)
  }, 300000)

  it('a fighter a step out of reach steps in once and strikes; once the player is farther than that, it never follows', async () => {
    const { play, frames, settle, squareUp, bodyOf, room } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const reach = play.strikeReach('jab')
    const start = { x: bodyOf(id).x, z: bodyOf(id).z }
    squareUp(id, reach + 0.2)
    let stepped = false
    frames(360, () => {
      if (play.npcOf(id)!.state === 'stepping') stepped = true
      return play.npcOf(id)!.striking !== null
    })
    const moved = Math.hypot(bodyOf(id).x - start.x, bodyOf(id).z - start.z)
    console.log(`npc attack: the player ${fmt(reach + 0.2)} away: stepped in ${stepped}, ${fmt(moved)}, then ${play.npcOf(id)!.striking?.id}`)
    expect(stepped).toBe(true)
    expect(moved).toBeGreaterThan(0.05)
    expect(moved).toBeLessThan(STEP_IN + 0.05)
    expect(play.npcOf(id)!.striking).not.toBeNull()
    frames(120)
    // the player 1.6 m away, still in guard: it does not come after it
    const there = { x: bodyOf(id).x, z: bodyOf(id).z }
    squareUp(id, 1.6)
    frames(240, () => void expect(play.npcOf(id)!.state).not.toBe('stepping'))
    expect(Math.hypot(bodyOf(id).x - there.x, bodyOf(id).z - there.z)).toBeLessThan(0.02)
    expect(room.playerHits.count).toBeLessThanOrEqual(1)
  }, 300000)
})
