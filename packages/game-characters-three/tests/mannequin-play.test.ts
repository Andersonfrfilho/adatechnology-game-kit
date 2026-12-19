import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { ASSISTED_BLEND_IN, ASSISTED_BLEND_OUT } from '../src/test-area/assisted'
import { MAX_RATE, MIN_RATE, locomotionOf, naturalSpeedOf, walkedBackwards } from '../src/test-area/mannequin-avatar'
import type { GaitSpeeds } from '../src/test-area/mannequin-avatar'
import { CANCEL_DISTANCE, cancelTimeline, facingIndexOf, newTimeline, otherPlaceOf, playPhaseOf, stepToward } from '../src/test-area/mannequin-play-logic'
import { MANNEQUIN_AREA_ID, PLAY_TOGGLE, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const SPEEDS: GaitSpeeds = { walk: 1, run: 2.4, crouch_walk: 0.6, crouch_run: 1.3 }
const still = { speed: 0, running: false, crouch: false, down: false }

describe('the clip the player body walks with', () => {
  it('stands still breathing, walks, runs on Shift or by speed, and keeps the feet on the floor by the rate', () => {
    expect(locomotionOf(still, SPEEDS)).toEqual({ id: 'idle', rate: 1 })
    expect(locomotionOf({ ...still, speed: 1.2 }, SPEEDS)).toEqual({ id: 'walk', rate: 1.2 })
    expect(locomotionOf({ ...still, speed: 1.2, running: true }, SPEEDS)).toEqual({ id: 'run', rate: 0.5 })
    // the room's walk (3.4 m/s) is faster than the walk clip can go: the run, at its own pace
    expect(locomotionOf({ ...still, speed: 3.4 }, SPEEDS).id).toBe('run')
    expect(locomotionOf({ ...still, speed: 3.4 }, SPEEDS).rate).toBeCloseTo(3.4 / 2.4, 9)
  })
  it('crouches still or moving, and lies prone when down', () => {
    expect(locomotionOf({ ...still, crouch: true }, SPEEDS).id).toBe('crouch_idle')
    expect(locomotionOf({ ...still, crouch: true, speed: 0.6 }, SPEEDS)).toEqual({ id: 'crouch_walk', rate: 1 })
    // the room's crouched walk (1.7 m/s): the crouched run, not the crouched walk at three times its pace
    expect(locomotionOf({ ...still, crouch: true, speed: 1.7 }, SPEEDS).id).toBe('crouch_run')
    expect(locomotionOf({ ...still, down: true, speed: 2 }, SPEEDS).id).toBe('prone')
  })
  it('does not flicker between the rest and the walk, nor between the walk and the run, around their thresholds', () => {
    expect(locomotionOf({ ...still, speed: 0.1 }, SPEEDS, 'idle').id).toBe('idle')
    expect(locomotionOf({ ...still, speed: 0.1 }, SPEEDS, 'walk').id).toBe('walk')
    const between = Math.sqrt(SPEEDS.walk * SPEEDS.run)
    expect(locomotionOf({ ...still, speed: between * 1.05 }, SPEEDS, 'walk').id).toBe('walk')
    expect(locomotionOf({ ...still, speed: between * 1.05 }, SPEEDS, 'run').id).toBe('run')
  })
  it('plays the gait backwards when the body steps back (the room turns it to the view, not to its way)', () => {
    // facing +z (yaw 0): a step to -z is backwards, to +z or sideways is not
    expect(walkedBackwards({ x: 0, z: -0.02 }, 0, false)).toBe(true)
    expect(walkedBackwards({ x: 0, z: 0.02 }, 0, true)).toBe(false)
    expect(walkedBackwards({ x: 0.02, z: 0 }, 0, false)).toBe(false)
    // facing -z (yaw pi, the room's view at yaw 0): a step to +z is backwards
    expect(walkedBackwards({ x: 0, z: 0.02 }, Math.PI, false)).toBe(true)
    // a step diagonally back keeps what it was between the two thresholds, and no step keeps it
    expect(walkedBackwards({ x: 0.02, z: -0.01 }, 0, true)).toBe(true)
    expect(walkedBackwards({ x: 0, z: 0 }, 0, true)).toBe(true)
  })
  it('holds the rate between its bounds', () => {
    expect(locomotionOf({ ...still, speed: 0.2 }, SPEEDS, 'walk').rate).toBe(MIN_RATE)
    expect(locomotionOf({ ...still, speed: 9, running: true }, SPEEDS).rate).toBe(MAX_RATE)
  })
  it('reads the ground speed of each gait clip from the posed body: the run covers more ground than the walk, the crouched walk less', () => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
    const speedOf = (id: string): number => naturalSpeedOf(skeleton, pure.compileSequence(skeleton, pure.bodyAnimationsOf(skeleton, pure.DEFAULT_SKILL).find((animation) => animation.id === id)!))
    const walk = speedOf('walk')
    // a walk cycle of 1.1 s: about a metre a second (Perry & Burnfield's 1.37 m/s is a brisker one)
    expect(walk).toBeGreaterThan(0.7)
    expect(walk).toBeLessThan(1.5)
    expect(speedOf('run')).toBeGreaterThan(walk * 1.5)
    expect(speedOf('crouch_walk')).toBeLessThan(walk)
  })
})

describe('the rules of the play mode', () => {
  it('faces the nearest body ahead within 2 m and 45 degrees', () => {
    // yaw 0 looks down -z
    const player = { x: 0, z: 0, yaw: 0 }
    expect(facingIndexOf(player, [{ x: 0, z: -1.5 }])).toBe(0)
    expect(facingIndexOf(player, [{ x: 0, z: 1 }])).toBe(-1)
    expect(facingIndexOf(player, [{ x: 0, z: -2.5 }])).toBe(-1)
    expect(facingIndexOf(player, [{ x: 1.2, z: -1 }])).toBe(-1)
    expect(facingIndexOf(player, [{ x: 0.5, z: -1.6 }, { x: -0.2, z: -1 }])).toBe(1)
    expect(facingIndexOf({ x: 0, z: 0, yaw: Math.PI / 2 }, [{ x: -1, z: 0 }])).toBe(0)
  })
  it('puts the other body where the staging puts it beside the player, whatever way the player faces', () => {
    const own = { x: 0, z: -0.37, yaw: 0 }
    const other = { x: 0, z: 0.37, yaw: Math.PI }
    // the player's body faces -z (yaw 0 of the view is the body's pi): the other stands 0.74 m in front, facing back
    const placed = otherPlaceOf({ x: 2, z: 3, yaw: Math.PI }, own, other)
    expect(placed.x).toBeCloseTo(2, 9)
    expect(placed.z).toBeCloseTo(3 - 0.74, 9)
    expect(Math.cos(placed.yaw)).toBeCloseTo(1, 9)
    for (const yaw of [0, 0.7, 2, -2.5]) {
      const at = otherPlaceOf({ x: 0, z: 0, yaw }, own, other)
      expect(Math.hypot(at.x, at.z)).toBeCloseTo(0.74, 9)
      // in front of the player's body (its front is +z turned by its yaw) and turned to face it
      expect(at.x * Math.sin(yaw) + at.z * Math.cos(yaw)).toBeCloseTo(0.74, 9)
      expect(Math.cos(at.yaw - yaw)).toBeCloseTo(-1, 9)
    }
  })
  it('steps a body to its place at a walking pace and turns it', () => {
    let place = { x: 0, z: 0, yaw: 0 }
    let frames = 0
    for (; frames < 600; frames++) {
      const step = stepToward(place, { x: 0.9, z: 0, yaw: 1 }, 1 / 60)
      expect(Math.hypot(step.place.x - place.x, step.place.z - place.z)).toBeLessThanOrEqual(0.9 / 60 + 1e-9)
      place = step.place
      if (step.arrived) break
    }
    expect(frames).toBeGreaterThan(55)
    expect(frames).toBeLessThan(65)
    expect(place.yaw).toBeCloseTo(1, 9)
  })
  it('steps to the place, settles in, plays, settles back, and is done', () => {
    const timeline = newTimeline()
    expect(playPhaseOf(timeline, 3, 2).phase).toBe('approach')
    timeline.arrivedAt = 3
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN / 2, 2).phase).toBe('in')
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 1, 2)).toMatchObject({ phase: 'play', weight: 1 })
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 1, 2).local).toBeCloseTo(1, 9)
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 2 + ASSISTED_BLEND_OUT / 2, 2).phase).toBe('out')
    expect(playPhaseOf(timeline, 3 + ASSISTED_BLEND_IN + 2 + ASSISTED_BLEND_OUT, 2).phase).toBe('done')
  })
  it('cut short, settles back from the pose it had, its clock held, without a jump', () => {
    const timeline = newTimeline()
    timeline.arrivedAt = 0
    const at = ASSISTED_BLEND_IN + 0.8
    cancelTimeline(timeline, at, 2)
    expect(playPhaseOf(timeline, at, 2)).toEqual({ phase: 'out', weight: 1, local: 0.8 })
    let before = 1
    for (let t = at; t < at + ASSISTED_BLEND_OUT; t += 0.005) {
      const now = playPhaseOf(timeline, t, 2)
      expect(now.local).toBe(0.8)
      expect(before - now.weight).toBeLessThan(0.05)
      before = now.weight
    }
    expect(playPhaseOf(timeline, at + ASSISTED_BLEND_OUT, 2).phase).toBe('done')
    // a second cut changes nothing
    cancelTimeline(timeline, at + 0.1, 2)
    expect(timeline.cancelledAt).toBe(at)
  })
})

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('the play mode on the mannequin area', () => {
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
    return { module, room, play, frames, settle }
  }

  it('enters from the bench: the room walks the mannequin, the row is put away, bodies stand about and a pair plays; leaving gives everything back', async () => {
    const { module, room, play, settle } = open()
    const shown = module.row.filter((mannequin) => mannequin.root.visible).length
    expect(shown).toBeGreaterThan(0)
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    expect(play.active).toBe(true)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    expect(module.row.every((mannequin) => !mannequin.root.visible)).toBe(true)
    expect(play.others.filter((other) => !other.pair)).toHaveLength(4)
    expect(play.others.filter((other) => other.pair)).toHaveLength(2)
    // the player's clips are compiled before the first step
    expect(play.avatar!.prepare()).toBe(false)
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    expect(play.active).toBe(false)
    expect(room.avatar).toBeNull()
    expect(module.row.filter((mannequin) => mannequin.root.visible)).toHaveLength(shown)
  })

  it('W walks at the speed of the body own walk and plays the walk; Shift runs', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    // out of the way of the bodies about (they stand ahead): face the other way
    const at = room.playerPosition
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
    frames(2)
    const gaits = play.avatar!.gaits()
    // a person's walk and run, not the room's 3.4 m/s jog
    expect(gaits.walk).toBeGreaterThan(1)
    expect(gaits.walk).toBeLessThan(1.6)
    expect(gaits.run).toBeGreaterThan(gaits.walk * 2)
    const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
    const speedOver = (count: number): number => {
      const [x0, , z0] = room.playerPosition
      frames(count)
      const [x1, , z1] = room.playerPosition
      return Math.hypot(x1 - x0, z1 - z0) / (count / 60)
    }
    press('keydown', 'KeyW')
    frames(30)
    expect(speedOver(30)).toBeCloseTo(gaits.walk, 1)
    expect(play.avatar!.locomotion.id).toBe('walk')
    press('keydown', 'ShiftLeft')
    frames(30)
    expect(speedOver(30)).toBeGreaterThan(gaits.walk * 1.4)
    expect(play.avatar!.locomotion.id).toBe('run')
    press('keyup', 'ShiftLeft')
    press('keyup', 'KeyW')
    frames(2)
  })

  it('a press with a body in front steps that body to its place, plays both roles and gives the player back; a second press is instant', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    // stand 1.5 m from her, looking at her
    room.look([woman.x, 1.6, woman.z + 1.5], [woman.x, 1.4, woman.z])
    frames(2)
    expect(play.nearest()).toMatchObject({ id: 'average_f' })
    expect(play.act('jab')).toBe(true)
    room.update(1 / 60)
    await play.ready()
    frames(1)
    expect(play.action).toMatchObject({ id: 'jab', other: 'average_f', theyAct: false })
    const seen = new Set<string>()
    for (let i = 0; i < 60 * 6 && play.action; i++) {
      frames(1)
      if (play.action) seen.add(play.action.phase)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['approach', 'in', 'play', 'out']))
    expect(play.action).toBeNull()
    // she stands where the jab placed her: in front of the player, at the jab's distance
    const placed = play.others.find((other) => other.id === 'average_f')!
    const feet = room.avatar!.root.position
    expect(Math.hypot(placed.x - feet.x, placed.z - feet.z)).toBeGreaterThan(0.5)
    expect(Math.hypot(placed.x - feet.x, placed.z - feet.z)).toBeLessThan(1)
    // the same action again is staged already: it begins at once
    expect(play.act('jab')).toBe(true)
    frames(1)
    expect(play.action).toMatchObject({ id: 'jab' })
  })

  it('"they act on me" gives the other body the first role, and moving cuts the action short', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    room.look([woman.x, 1.6, woman.z + 1.2], [woman.x, 1.4, woman.z])
    frames(2)
    play.toggleTheyAct()
    expect(play.act('handshake')).toBe(true)
    room.update(1 / 60)
    await play.ready()
    frames(1)
    expect(play.action).toMatchObject({ id: 'handshake', theyAct: true })
    for (let i = 0; i < 120 && play.action?.phase !== 'play'; i++) frames(1)
    expect(play.action?.phase).toBe('play')
    const at = room.avatar!.root.position.clone()
    room.look([at.x + CANCEL_DISTANCE * 3, 1.6, at.z], [woman.x, 1.4, woman.z])
    frames(1)
    expect(play.action?.phase).toBe('out')
    frames(Math.ceil(ASSISTED_BLEND_OUT * 60) + 2)
    expect(play.action).toBeNull()
  })

  it('offers nothing with nobody in front', async () => {
    const { room, play, frames, settle } = open()
    play.enter()
    await settle()
    const woman = play.others.find((other) => other.id === 'average_f')!
    // facing away from her
    room.look([woman.x, 1.6, woman.z + 1.2], [woman.x, 1.4, woman.z + 5])
    frames(2)
    expect(play.nearest()).toBeNull()
    expect(play.act('jab')).toBe(false)
  })
})
