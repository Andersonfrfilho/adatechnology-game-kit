import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { LAND_MOVING, LAND_STILL, ROOM_JUMP_AIR } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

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
  const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
  return { module, room, play, frames, settle, press }
}

const DT = 1 / 60
const still = { speed: 0, running: false, crouch: false, down: false }
/** The pitch of a node's front (+z of its own frame) over the horizon, radians. */
const frontPitch = (node: THREE.Object3D): number => {
  node.updateWorldMatrix(true, false)
  const q = node.getWorldQuaternion(new THREE.Quaternion())
  return Math.asin(new THREE.Vector3(0, 0, 1).applyQuaternion(q).y)
}

// the play mode's solves once for the file, outside every test's own time (support/warm-play.ts)
beforeAll(warmPlay, WARM_PLAY_MS)

describe('the jump and the landing of the player body', () => {
  /** How high over the root the lowest toe joint is: the ball of the foot on the floor reads about the same standing still. */
  const toesOver = (avatar: NonNullable<ReturnType<typeof open>['play']['avatar']>): number => {
    avatar.root.updateWorldMatrix(true, true)
    const y = (id: string): number => avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3()).y
    return Math.min(y('toesL'), y('toesR')) - avatar.root.position.y
  }
  const jumpOnce = async (walk: boolean) => {
    const h = open()
    h.play.enter()
    await h.settle()
    h.frames(60)
    // a first step settles the walker on the floor (a jump from the very spot the area opens at is not taken)
    h.press('keydown', 'KeyW')
    h.frames(10)
    if (!walk) h.press('keyup', 'KeyW')
    h.frames(walk ? 0 : 40)
    const avatar = h.play.avatar!
    const rows: { f: number; airborne: boolean; clip: string | null; phase: string | null; time: number; toes: number; y: number; loc: string }[] = []
    const idleToes = toesOver(avatar)
    h.press('keydown', 'Space')
    for (let f = 0; f < 110; f++) {
      h.frames(1)
      if (f === 1) h.press('keyup', 'Space')
      const air = avatar.air
      rows.push({ f, airborne: h.room.playerPosition[1] > 1e-4, clip: air?.clip ?? null, phase: air?.phase ?? null, time: air?.time ?? 0, toes: toesOver(avatar), y: avatar.root.position.y, loc: avatar.locomotion.id })
    }
    if (walk) h.press('keyup', 'KeyW')
    return { rows, idleToes, avatar }
  }

  it('measures the room jump: it is in the air for 0.8 s, the declared flight time of the body', async () => {
    const { rows } = await jumpOnce(false)
    const flight = rows.filter((row) => row.airborne).length * DT
    console.log(`jump: the room's jump on the spot is in the air ${flight.toFixed(3)} s (declared ${ROOM_JUMP_AIR} s)`)
    expect(Math.abs(flight - ROOM_JUMP_AIR)).toBeLessThan(0.05)
  })

  it('a jump on the spot plays `jump` for the flight, maps its flight onto the real one, lands and goes back to the rest, with the feet on the floor at both ends', async () => {
    const { rows, idleToes } = await jumpOnce(false)
    const flying = rows.filter((row) => row.phase === 'flight')
    expect(flying.length).toBeGreaterThan(30)
    expect(new Set(flying.map((row) => row.clip))).toEqual(new Set(['jump']))
    // the clip goes from its take-off to its touch-down while the room is up, never ahead of it
    const compiledFlight = { takeoff: 0.62, touchdown: 0.62 + 0.45 }
    expect(flying[0]!.time).toBeGreaterThanOrEqual(compiledFlight.takeoff)
    expect(flying[0]!.time).toBeLessThan(compiledFlight.takeoff + 0.1)
    expect(flying.at(-1)!.time).toBeGreaterThan(compiledFlight.touchdown - 0.03)
    for (let k = 1; k < flying.length; k++) expect(flying[k]!.time).toBeGreaterThanOrEqual(flying[k - 1]!.time)
    // feet: the flight is taken with the ball of the foot where it stands, and the touch-down meets the floor where the body's own rest does
    console.log(`jump: toes over the root at rest ${idleToes.toFixed(3)}, at the flight's first frame ${flying[0]!.toes.toFixed(3)}, at the touch-down frame ${rows.find((row) => row.phase === 'land')!.toes.toFixed(3)}`)
    expect(Math.abs(flying[0]!.toes - idleToes)).toBeLessThan(0.03)
    const landed = rows.findIndex((row) => row.phase === 'land')
    expect(landed).toBeGreaterThan(flying.length)
    expect(Math.abs(rows[landed]!.toes - idleToes)).toBeLessThan(0.03)
    // the landing plays once and is short, then the rest breathes again
    const landing = rows.filter((row) => row.phase === 'land')
    expect(landing.length * DT).toBeGreaterThan(LAND_MOVING - 0.05)
    expect(landing.length * DT).toBeLessThan(LAND_STILL + 0.1)
    expect(rows.at(-1)!.phase).toBeNull()
    expect(rows.at(-1)!.loc).toBe('idle')
  })

  it('a jump while walking plays `jump_forward`, and the walk takes over after its landing', async () => {
    const { rows } = await jumpOnce(true)
    const flying = rows.filter((row) => row.phase === 'flight')
    expect(new Set(flying.map((row) => row.clip))).toEqual(new Set(['jump_forward']))
    expect(rows.filter((row) => row.phase === 'land').length * DT).toBeLessThan(LAND_STILL + 0.1)
    expect(rows.at(-1)!.phase).toBeNull()
    expect(rows.at(-1)!.loc).toBe('walk')
  })

  it('a fall without a jump holds the flight pose of the landing clip short of its contact, then lands', async () => {
    const h = open()
    h.play.enter()
    await h.settle()
    const avatar = h.play.avatar!
    // standing on a ledge 1.5 m up
    avatar.root.position.y = 1.5
    for (let i = 0; i < 30; i++) avatar.update(DT, still)
    const seen: { clip: string; phase: string; time: number }[] = []
    // walks off a ledge: the feet only go down
    let y = 1.5
    for (let i = 0; i < 80; i++) {
      avatar.root.position.y = y
      avatar.update(DT, { ...still, airborne: true })
      if (avatar.air) seen.push({ ...avatar.air })
      y -= 0.02
    }
    expect(new Set(seen.map((row) => row.clip))).toEqual(new Set(['land']))
    expect(seen.every((row) => row.phase === 'flight')).toBe(true)
    // the fall's pose is held short of the contact of the clip (0.44 s)
    expect(Math.max(...seen.map((row) => row.time))).toBeLessThan(0.44)
    expect(Math.max(...seen.map((row) => row.time))).toBeGreaterThan(0.35)
    avatar.root.position.y = 0
    avatar.update(DT, still)
    expect(avatar.air).toMatchObject({ clip: 'land', phase: 'land' })
    expect(avatar.air!.time).toBeGreaterThanOrEqual(0.44)
    for (let i = 0; i < 60; i++) avatar.update(DT, still)
    expect(avatar.air).toBeNull()
  })

  it('a hop of a frame or two (a step down a stair) is not played as a jump', async () => {
    const h = open()
    h.play.enter()
    await h.settle()
    const avatar = h.play.avatar!
    for (let i = 0; i < 30; i++) avatar.update(DT, still)
    for (let i = 0; i < 3; i++) avatar.update(DT, { ...still, airborne: true })
    avatar.update(DT, still)
    expect(avatar.air).toBeNull()
    expect(avatar.locomotion.id).toBe('idle')
  })
})

describe('the head follows the camera pitch', () => {
  const standing = async () => {
    const h = open()
    h.play.enter()
    await h.settle()
    const avatar = h.play.avatar!
    const settleAt = (pitch: number, state: Partial<Parameters<typeof avatar.update>[1]> = {}): void => {
      for (let i = 0; i < 90; i++) avatar.update(DT, { ...still, ...state, pitch })
    }
    settleAt(0)
    return { avatar, settleAt }
  }
  const head = (avatar: { mannequin: { nodes: ReadonlyMap<string, THREE.Object3D> } }) => avatar.mannequin.nodes.get('head')!

  it('pitches the head to the view down and up, within the skeleton\'s own ranges, thoracic joint past the neck\'s', async () => {
    const { avatar, settleAt } = await standing()
    const level = frontPitch(head(avatar))
    const limits = avatar.pitchRange()
    const at = (pitch: number): number => {
      settleAt(pitch)
      return frontPitch(head(avatar)) - level
    }
    // inside what the neck and the head reach (45 degrees) the head looks where the view does
    expect(at(-0.4)).toBeCloseTo(-0.4, 1)
    expect(at(0.4)).toBeCloseTo(0.4, 1)
    // past it the thoracic joint adds its own, up to the limit the view is held to
    const down = at(-limits.down)
    const up = at(limits.up)
    console.log(`pitch: the view's range is ${(limits.down * 57.2958).toFixed(1)} degrees down and ${(limits.up * 57.2958).toFixed(1)} up; the head reaches ${(down * 57.2958).toFixed(1)} and ${(up * 57.2958).toFixed(1)}`)
    expect(down).toBeLessThan(-0.75)
    expect(down).toBeGreaterThan(-limits.down - 0.05)
    expect(up).toBeGreaterThan(0.75)
    expect(up).toBeLessThan(limits.up + 0.05)
    // asked for more than the body has, it stops at the joints' limits: nothing breaks the skeleton
    const far = at(-1.5)
    expect(far).toBeGreaterThan(-limits.down - 0.05)
  })

  it('takes the declared range from the skeleton: neck and head flexion plus the eyes\' depression down, their extension plus the eyes\' elevation up', async () => {
    const { avatar } = await standing()
    const sk = avatar.skeleton
    const range = (id: string) => ({ min: sk.min[sk.index.get(id)! * 3]!, max: sk.max[sk.index.get(id)! * 3]! })
    const [neck, headJoint, eye] = [range('neck'), range('head'), range('eyeL')]
    expect(avatar.pitchRange().down * (180 / Math.PI)).toBeCloseTo(neck.max + headJoint.max - eye.min, 6)
    expect(avatar.pitchRange().up * (180 / Math.PI)).toBeCloseTo(-neck.min - headJoint.min + eye.max, 6)
  })

  it('smooths the view: a step is reached over a few frames, a 60 Hz tremor of the view stays far smaller in the head', async () => {
    const { avatar, settleAt } = await standing()
    const angle = (): number => frontPitch(head(avatar))
    const level = angle()
    let before = level
    const steps: number[] = []
    for (let i = 0; i < 30; i++) {
      avatar.update(DT, { ...still, pitch: -0.6 })
      steps.push(angle() - before)
      before = angle()
    }
    // no jump to the view in one frame, and it keeps going the same way (no overshoot) until it arrives
    expect(Math.abs(steps[0]!)).toBeLessThan(0.6 * (1 - Math.exp(-22 * DT)) + 0.02)
    expect(steps.every((step) => step <= 1e-9)).toBe(true)
    expect(angle() - level).toBeCloseTo(-0.6, 1)
    settleAt(-0.3)
    const base = angle()
    let low = Infinity
    let high = -Infinity
    for (let i = 0; i < 120; i++) {
      avatar.update(DT, { ...still, pitch: -0.3 + (i % 2 === 0 ? 0.02 : -0.02) })
      low = Math.min(low, angle())
      high = Math.max(high, angle())
    }
    console.log(`pitch: a view trembling by +-0.020 rad moves the head by +-${((high - low) / 2).toFixed(4)} rad around ${base.toFixed(3)}`)
    expect((high - low) / 2).toBeLessThan(0.02 / 2)
  })

  it('looking down, the eye goes forward and down over the chest as a head does; looking up, back and up', async () => {
    const { avatar, settleAt } = await standing()
    const eye = (): THREE.Vector3 => avatar.eye().clone()
    // the body's front is +z in its own frame; the root here is not turned
    avatar.root.rotation.set(0, 0, 0)
    avatar.root.updateWorldMatrix(true, true)
    settleAt(0)
    const level = eye()
    settleAt(-1)
    const down = eye()
    settleAt(0.8)
    const up = eye()
    console.log(`pitch: the eye moves by (forward ${(down.z - level.z).toFixed(3)}, up ${(down.y - level.y).toFixed(3)}) m looking down 57 degrees, (${(up.z - level.z).toFixed(3)}, ${(up.y - level.y).toFixed(3)}) looking up 46`)
    expect(down.z - level.z).toBeGreaterThan(0.05)
    expect(down.y - level.y).toBeLessThan(-0.03)
    expect(up.z - level.z).toBeLessThan(0)
  })

  it('leaves the head to the clip while the body is down', async () => {
    const { avatar, settleAt } = await standing()
    settleAt(-0.7, { down: true })
    const prone = frontPitch(head(avatar))
    // the lying clip breathes (BREATH_SECONDS = 4): its head moves a little with the chest, so the two readings must be a whole number of breaths apart, the same breath phase
    for (let i = 0; i < 240; i++) avatar.update(DT, { ...still, down: true, pitch: 0 })
    expect(prone).toBeCloseTo(frontPitch(head(avatar)), 6)
  })
})
