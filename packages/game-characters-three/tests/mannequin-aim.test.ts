import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { aimWeightOf } from '../src/test-area/mannequin-avatar'
import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The player's punches go to the face of the body in front (owner, 2026-12-19: "quando tiver em 1 e 3 pessoa e eu der socos deve ser mirado no rosto do oponente e se ele defender o soco não deve
 * chegar no rosto deve parar na defesa"): the knuckles land where the duel's staging lands a fist on that body (`strikeLandingOf`), whatever its height; a block stops them on the guard
 * (`strikeGuardPointOf`); nobody in reach, the strike is its clip. The first and the third person are the same body: one check holds for both.
 */

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

type Vec = [number, number, number]
const distance = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const fmt = (m: number): string => `${(m * 100).toFixed(1)} cm`

const open = () => {
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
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
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  /** The world position of a joint of the player's body as drawn. */
  const jointOf = (id: string): Vec => {
    const node = avatar().mannequin.nodes.get(id)!
    avatar().root.updateMatrixWorld(true)
    const at = node.getWorldPosition(new THREE.Vector3())
    return [at.x, at.y, at.z]
  }
  /** The body `id` as drawn now: its shown pose posed, and a point of its frame carried to the world (and back). */
  const posedOf = (id: string): pure.PosedSkeleton => {
    const state = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
    return posed
  }
  const toWorld = (id: string, p: ArrayLike<number>): Vec => {
    const body = bodyOf(id)
    return [body.x + p[0]! * Math.cos(body.yaw) + p[2]! * Math.sin(body.yaw), p[1]!, body.z - p[0]! * Math.sin(body.yaw) + p[2]! * Math.cos(body.yaw)]
  }
  const toBody = (id: string, p: Vec): Vec => {
    const body = bodyOf(id)
    const dx = p[0] - body.x
    const dz = p[2] - body.z
    return [dx * Math.cos(body.yaw) - dz * Math.sin(body.yaw), p[1], dx * Math.sin(body.yaw) + dz * Math.cos(body.yaw)]
  }
  /** Where the duel's staging lands the knuckles of `strike` (thrown with `hand`) on body `id` as it stands now, and the face's surface there (no skin). */
  const landingOf = (id: string, strike: string, hand: 'L' | 'R'): { readonly point: Vec; readonly surface: Vec; readonly posed: pure.PosedSkeleton } => {
    const state = play.npcOf(id)!
    const me = avatar()
    const yaw = me.root.rotation.y
    const outward = hand === 'R' ? -1 : 1
    const body = bodyOf(id)
    const side = Math.sign(outward * Math.cos(yaw) * Math.cos(body.yaw) + outward * Math.sin(yaw) * Math.sin(body.yaw)) || 1
    const out = new Float64Array(6)
    const shell = pure.interaction.bodyShellOf(state.skeleton)
    const target = pure.interaction.strikeKindOf(strike)!.target
    pure.interaction.strikeLandingOf(me.skeleton, shell, posedOf(id), target, side, pure.interaction.strikeSkinOf(me.skeleton), out)
    const point = toWorld(id, out)
    pure.interaction.strikeLandingOf(me.skeleton, shell, posedOf(id), target, side, 0, out)
    return { point, surface: toWorld(id, out), posed: posedOf(id) }
  }
  /** How deep the knuckles' skin (`knuckle`, world) is in body `id`'s head and trunk as it stood (`posed`, by default as it stands now; 0 outside). */
  const depthOf = (id: string, knuckle: Vec, posed: pure.PosedSkeleton = posedOf(id)): number => {
    const state = play.npcOf(id)!
    const p = toBody(id, knuckle)
    return pure.interaction.depthIn(pure.interaction.bodyShellOf(state.skeleton), posed, p[0], p[1], p[2], { torso: true, head: true, arms: false }, avatar().skeleton.measures.sections.hand.thickness / 2)
  }
  /**
   * Throws `strike` and runs the frames to its contact: the knuckles of its hand at the contact, with what `before` read of the bodies on the frame before it (the player's body is posed
   * before the bodies about in a frame: what the fist was thrown at is the frame before's), and `after` once the contact's frame is over.
   */
  const throwAt = <T>(strike: string, before: (hand: 'L' | 'R') => T): { readonly knuckle: Vec; readonly seen: T; readonly hand: 'L' | 'R'; readonly aimed: boolean; readonly shortBy: number } => {
    const contacts = play.fight.contacts
    expect(play.act(strike)).toBe(true)
    const hand = avatar().fight.fistOf(strike)!.hand
    let seen = before(hand)
    let aimed = false
    for (let i = 0; i < 120; i++) {
      seen = before(hand)
      frames(1)
      if (avatar().aimed) aimed = true
      if (play.fight.contacts > contacts) return { knuckle: jointOf(`middleMCP${hand}`), seen, hand, aimed, shortBy: avatar().aimed?.shortBy ?? 0 }
    }
    throw new Error(`no contact of ${strike}`)
  }
  return { room, play, frames, settle, bodyOf, standAt, jointOf, posedOf, toWorld, toBody, landingOf, depthOf, throwAt, avatar }
}

describe('the player punches the face of the body in front', () => {
  it('rises to the contact and eases back over the recovery', () => {
    expect(aimWeightOf(0, 0.3, 0.6)).toBe(0)
    expect(aimWeightOf(0.15, 0.3, 0.6)).toBeCloseTo(0.5, 9)
    expect(aimWeightOf(0.3, 0.3, 0.6)).toBe(1)
    expect(aimWeightOf(0.45, 0.3, 0.6)).toBeCloseTo(0.5, 9)
    expect(aimWeightOf(0.6, 0.3, 0.6)).toBe(0)
  })

  it('a jab lands on the face of the woman, the child and the tall man, at their height; nobody in reach, it is the clip in the air', async () => {
    const { play, frames, settle, standAt, landingOf, depthOf, throwAt, avatar } = open()
    play.enter()
    await settle()
    const reach = play.strikeReach('jab')
    const heights: Record<string, { fist: number; face: number }> = {}
    for (const id of ['average_f', 'child', 'tall_m']) {
      expect(play.cast(id, 'untrained')).toBe(true)
      standAt(id, reach - 0.1)
      frames(90)
      // the first blow on a body may find its staging not cached yet: thrown once, then measured
      throwAt('jab', () => null)
      await play.ready()
      frames(240)
      standAt(id, reach - 0.1)
      frames(90)
      const shot = throwAt('jab', (hand) => landingOf(id, 'jab', hand))
      const off = distance(shot.knuckle, shot.seen.point)
      // the body the fist was thrown at: as it stood the frame before the contact (the contact's own frame starts its reaction, after the fist is posed)
      const depth = depthOf(id, shot.knuckle, shot.seen.posed)
      console.log(`aim: jab on ${id}: knuckles ${fmt(off)} from the landing point (face surface ${fmt(distance(shot.knuckle, shot.seen.surface))} away), skin ${fmt(depth)} in the body (${fmt(depthOf(id, shot.knuckle))} once it reacts), arm short by ${fmt(shot.shortBy)}, fist at ${shot.knuckle[1].toFixed(3)} m, face at ${shot.seen.point[1].toFixed(3)} m`)
      expect(shot.aimed).toBe(true)
      expect(off).toBeLessThan(0.03)
      expect(depth).toBeLessThan(0.005)
      heights[id] = { fist: shot.knuckle[1], face: shot.seen.point[1] }
      frames(240)
    }
    // the fist goes down to the child's face and up to the tall man's
    expect(heights.child!.fist).toBeLessThan(heights.average_f!.fist - 0.15)
    expect(heights.tall_m!.fist).toBeGreaterThan(heights.average_f!.fist + 0.05)
    for (const id of ['average_f', 'child', 'tall_m']) expect(Math.abs(heights[id]!.fist - heights[id]!.face)).toBeLessThan(0.03)

    // nobody in reach: the knuckles at the contact are the clip's, where the fight layer measured them
    standAt('average_f', 3.4)
    frames(240)
    const air = throwAt('jab', () => null)
    const clip = avatar().fight.fistOf('jab')!.knuckle
    const own = avatar().root.localToWorld(new THREE.Vector3(clip[0]!, clip[1]!, clip[2]!))
    const offClip = distance(air.knuckle, [own.x, own.y, own.z])
    console.log(`aim: jab in the air: knuckles ${fmt(offClip)} from the clip's`)
    expect(air.aimed).toBe(false)
    expect(offClip).toBeLessThan(0.01)
  }, 300000)

  it('a jab whose fist stops short of the child hits nothing: no hit counted, the child not hurt; in reach it is hit', async () => {
    const { play, frames, settle, standAt, throwAt } = open()
    play.enter()
    await settle()
    const id = 'child'
    expect(play.cast(id, 'untrained')).toBe(true)
    const reach = play.strikeReach('jab')
    // the stagings the blow needs are cached before: a blow that did arrive would be answered
    const ready = play.ready()
    frames(60)
    await ready
    // the fist stops about 20 cm short of the face (the arm is straight): the child sees it come and is not hit
    standAt(id, 1.0)
    frames(240)
    const before = { hits: play.fight.hits, landed: play.fight.landed, counterHits: play.fight.counterHits }
    const far = throwAt('jab', () => null)
    frames(60)
    console.log(`aim: jab at the child from 1.00 m (reach ${reach.toFixed(3)} m): arm short by ${fmt(far.shortBy)}`)
    expect(far.shortBy).toBeGreaterThan(0.15)
    expect(far.shortBy).toBeLessThan(0.25)
    expect(play.fight.hits).toBe(before.hits)
    expect(play.fight.landed).toBe(before.landed)
    expect(play.fight.counterHits).toBe(before.counterHits)
    expect(play.npcOf(id)!.hurt).toBeNull()
    expect(play.npcOf(id)!.outcome).not.toBe('receive')
    // in reach the same blow lands: counted, the child hurt
    standAt(id, 0.7)
    frames(240)
    const near = throwAt('jab', () => null)
    frames(60)
    expect(near.shortBy).toBeLessThan(0.03)
    expect(play.fight.hits).toBe(before.hits + 1)
    expect(play.fight.landed).toBe(before.landed + 1)
    expect(play.npcOf(id)!.hurt).not.toBeNull()
  }, 300000)

  it('a blocked jab and hook stop on the guard, in front of the face, never in it', async () => {
    const { play, frames, settle, standAt, landingOf, depthOf, throwAt, posedOf, toWorld, toBody, bodyOf, jointOf, avatar } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(240)
    const reach = play.strikeReach('jab')
    for (const strike of ['jab', 'hook']) {
      /** The player squares up: a jab in the air out of reach (the guard comes up), then in front of the body. */
      const squareUp = (): void => {
        standAt(id, 3.2)
        frames(2)
        expect(play.act('jab')).toBe(true)
        frames(45)
        standAt(id, reach - 0.1)
        frames(60)
      }
      squareUp()
      throwAt(strike, () => null)
      await play.ready()
      frames(240)
      squareUp()
      const blocked = play.fight.blocked
      const shot = throwAt(strike, (hand) => {
        const kind = pure.interaction.strikeKindOf(strike)!
        const state = play.npcOf(id)!
        const shoulder = jointOf(`shoulder${hand}`)
        const from = toBody(id, shoulder)
        const out = new Float64Array(6)
        const posed = posedOf(id)
        pure.interaction.strikeGuardPointOf(state.skeleton, posed, { hand: hand === 'R' ? 'left' : 'right', part: kind.block }, from[0], from[1], from[2], pure.interaction.strikeSkinOf(avatar().skeleton), out)
        // the guard itself: the glove's middle or the forearm's third by the wrist
        const g = hand === 'R' ? 'L' : 'R'
        const [a, b] = kind.block === 'glove' ? [`wrist${g}`, `middleMCP${g}`] : [`elbow${g}`, `wrist${g}`]
        const share = kind.block === 'glove' ? 0.5 : 0.7
        const ia = state.skeleton.index.get(a)! * 3
        const ib = state.skeleton.index.get(b)! * 3
        const part = [0, 1, 2].map((c) => posed.position[ia + c]! + share * (posed.position[ib + c]! - posed.position[ia + c]!))
        return { guard: toWorld(id, out), part: toWorld(id, part), face: landingOf(id, strike, hand).surface, shoulder }
      })
      frames(120)
      expect(play.npcOf(id)!.outcome).toBe('block')
      expect(play.fight.blocked).toBe(blocked + 1)
      const { guard, part, face, shoulder } = shot.seen
      const off = distance(shot.knuckle, guard)
      const depth = depthOf(id, shot.knuckle)
      console.log(
        `aim: blocked ${strike} on ${id} (${bodyOf(id).x.toFixed(2)}, ${bodyOf(id).z.toFixed(2)}): knuckles ${fmt(off)} from the guard point, ${fmt(distance(shot.knuckle, face))} from the face; from the fist's shoulder the knuckles ${fmt(distance(shot.knuckle, shoulder))}, the guard ${fmt(distance(part, shoulder))}, the face ${fmt(distance(face, shoulder))}; skin ${fmt(depth)} in the head or trunk, arm short by ${fmt(shot.shortBy)}`,
      )
      expect(shot.aimed).toBe(true)
      expect(off).toBeLessThan(0.03)
      // the guard is between the fist and the face, and the fist stops before it: nearer the fist's shoulder than the guard, on the guard's side facing it
      expect(distance(part, shoulder)).toBeLessThan(distance(face, shoulder))
      expect(distance(shot.knuckle, shoulder)).toBeLessThan(distance(part, shoulder))
      expect((shot.knuckle[0] - part[0]) * (shoulder[0] - part[0]) + (shot.knuckle[1] - part[1]) * (shoulder[1] - part[1]) + (shot.knuckle[2] - part[2]) * (shoulder[2] - part[2])).toBeGreaterThan(0)
      // a straight punch meets the glove square in front of the face: the knuckles stay farther from the face than the glove (a hook's forearm is beside the jaw, its fist across the forearm's outside)
      if (strike === 'jab') expect(distance(shot.knuckle, face)).toBeGreaterThan(distance(part, face))
      expect(depth).toBe(0)
      frames(240)
    }
  }, 300000)
})
