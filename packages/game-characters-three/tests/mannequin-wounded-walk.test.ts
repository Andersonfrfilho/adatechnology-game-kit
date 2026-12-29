import { skeleton as pure } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { createMannequinTarget } from '../src/test-area/mannequin-target'
import { WOUND_OTHER, WOUND_PLAYER, createBodyWounds, woundedBodyOf } from '../src/test-area/mannequin-wounds'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { skeletonOf } from './helpers/anatomy'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

// Owner, 2026-12-27: "it must change how it runs or walks depending on where the wound is": the player and a body about, on the real play mode, seen from its eyes and from outside.
const DT = 1 / 60
const FLOOR = 0.004
const HEEL_RADIUS = 0.185

let leave = (): void => undefined
afterEach(() => leave())
const open = async (dt = DT) => {
  const container = document.body.appendChild(document.createElement('div'))
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer, ui: false })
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
  const frames = (count: number, each: () => void = () => undefined): void => {
    for (let i = 0; i < count; i++) {
      room.update(dt)
      each()
    }
  }
  play.enter()
  frames(40)
  const ready = play.ready()
  frames(1)
  await ready
  frames(60)
  const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
  leave = () => {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) press('keyup', code)
    play.exit()
    room.dispose()
    container.remove()
  }
  return { room, play, frames, press }
}

type Body = { readonly skeleton: pure.Skeleton; read(): { readonly posed: pure.PosedSkeleton; readonly pose: Float64Array; readonly x: number; readonly z: number; readonly yaw: number } }
/** Follows both feet of `body` over the ground: the metres each slid while on the floor, step by step, how low a sole went, the metres it walked and the largest turn of a joint of the legs in a frame. */
const follow = (body: Body) => {
  const { skeleton } = body
  const on: Record<'L' | 'R', { x: number; z: number; slid: number; frames: number } | null> = { L: null, R: null }
  const slides: { side: 'L' | 'R'; slid: number }[] = []
  const legs = (['hip', 'knee', 'ankle'] as const).flatMap((name) => (['L', 'R'] as const).map((side) => skeleton.slot[skeleton.index.get(`${name}${side}`)!]!))
  let lowest = 0, metres = 0, jump = 0
  let last: { x: number; z: number; pose: Float64Array } | null = null
  return {
    step(): void {
      const { posed, pose, x, z, yaw } = body.read()
      if (last) metres += Math.hypot(x - last.x, z - last.z)
      if (last) for (const slot of legs) jump = Math.max(jump, Math.abs(pose[slot]! - last.pose[slot]!))
      last = { x, z, pose: Float64Array.from(pose) }
      for (const side of ['L', 'R'] as const) {
        const sole = pure.lowestSupport(skeleton, posed, side)
        lowest = Math.min(lowest, sole)
        const ankle = skeleton.index.get(`ankle${side}`)! * 4, toes = skeleton.index.get(`toes${side}`)! * 3
        const [qx, qy, qz, qw] = [0, 1, 2, 3].map((n) => posed.orientation[ankle + n]!) as [number, number, number, number]
        const pitch = Math.atan2(2 * (qy * qz - qw * qx), 1 - 2 * (qx * qx + qy * qy))
        const ahead = posed.position[toes + 2]! + (pitch > 0 ? HEEL_RADIUS * (1 - Math.cos(pitch)) + 0.02 * Math.sin(pitch) : 0)
        const at = { x: x + posed.position[toes]! * Math.cos(yaw) + ahead * Math.sin(yaw), z: z - posed.position[toes]! * Math.sin(yaw) + ahead * Math.cos(yaw) }
        const now = on[side]
        if (sole >= FLOOR) {
          if (now && now.frames > 5) slides.push({ side, slid: now.slid })
          on[side] = null
        } else if (now) {
          now.slid = Math.max(now.slid, Math.hypot(at.x - now.x, at.z - now.z))
          now.frames++
        } else on[side] = { ...at, slid: 0, frames: 0 }
      }
    },
    get result() {
      return { slides, lowest, metres, jump }
    },
  }
}
const playerOf = (avatar: MannequinAvatar): Body => ({ skeleton: avatar.skeleton, read: () => ({ posed: avatar.drawn, pose: avatar.pose, x: avatar.root.position.x, z: avatar.root.position.z, yaw: avatar.root.rotation.y }) })

beforeAll(warmPlay, WARM_PLAY_MS)

describe('the player walks by its wounds', () => {
  it.each(['first', 'third'] as const)('in the %s person: hurt in a leg it limps, slower, its feet where they landed, and with a grave wound it neither runs nor lifts it', async (view) => {
    const { room, play, frames, press } = await open()
    room.setCameraMode(view)
    const avatar = play.avatar!
    press('keydown', 'KeyW')
    frames(90)
    const walked = (count: number) => {
      const feet = follow(playerOf(avatar))
      frames(count, feet.step)
      return feet.result
    }
    const healthy = walked(90)
    expect(healthy.metres / 1.5).toBeCloseTo(avatar.gaits().walk, 1)
    // it comes in the middle of a step
    play.setWound(WOUND_PLAYER, 'leg_left')
    const arrival = walked(60)
    expect(arrival.jump).toBeLessThan(healthy.jump * 1.4)
    const limping = walked(240)
    console.log(view, 'healthy', healthy.metres / 1.5, healthy.jump, 'limp', limping.metres / 4, limping.jump, limping.slides.map(({ side, slid }) => `${side}${(slid * 1000).toFixed(0)}`).join(' '))
    expect(limping.metres / 4).toBeLessThan((healthy.metres / 1.5) * 0.9)
    expect(limping.slides.length).toBeGreaterThan(5)
    for (const { slid } of limping.slides) expect(slid).toBeLessThan(0.045)
    expect(limping.lowest).toBeGreaterThan(-0.002)
    expect(limping.jump).toBeLessThan(healthy.jump * 1.4)
    // a grave one, with Shift held
    play.setWound(WOUND_PLAYER, 'leg_right_grave')
    press('keydown', 'ShiftLeft')
    frames(90)
    const dragging = walked(240)
    console.log(view, 'drag', dragging.metres / 4, dragging.jump, dragging.slides.map(({ side, slid }) => `${side}${(slid * 1000).toFixed(0)}`).join(' '))
    expect(avatar.locomotion.id).toBe('walk')
    expect(dragging.metres / 4).toBeLessThan((healthy.metres / 1.5) * 0.45)
    const good = dragging.slides.filter(({ side }) => side === 'L')
    expect(good.length).toBeGreaterThan(1)
    for (const { slid } of good) expect(slid).toBeLessThan(0.045)
    expect(dragging.lowest).toBeGreaterThan(-0.002)
    press('keyup', 'ShiftLeft')
    // healed, it walks as before
    play.setWound(WOUND_PLAYER, 'none')
    frames(120)
    const healed = walked(90)
    expect(healed.metres / 1.5).toBeCloseTo(healthy.metres / 1.5, 1)
    expect(healed.jump).toBeCloseTo(healthy.jump, 0)
  }, 300_000)

  it('kicks to the same thigh add up to a limp; two legs gravely hurt take it down, it crawls and C does not lift it', async () => {
    const { play, frames, press } = await open()
    const avatar = play.avatar!
    const kick = () => avatar.hitBy({ direction: [0, 0, 1], strength: 1, place: 'thighL' })
    kick()
    frames(60)
    expect(play.woundsOf('player')!.capabilities.walk.gait).toBe('normal')
    kick()
    frames(60)
    expect(play.woundsOf('player')!.capabilities.walk).toMatchObject({ gait: 'limp', side: 'L' })
    for (let i = 0; i < 4000 && !play.prone?.ready; i++) {
      frames(10)
      await play.ready()
    }
    play.setWound(WOUND_PLAYER, 'both_legs_grave')
    for (let i = 0; i < 1500 && play.prone?.state !== 'prone'; i++) frames(1)
    expect(play.prone?.state).toBe('prone')
    const { x, z } = avatar.root.position
    press('keydown', 'KeyW')
    frames(240)
    press('keyup', 'KeyW')
    expect(Math.hypot(avatar.root.position.x - x, avatar.root.position.z - z)).toBeGreaterThan(0.3)
    expect(play.pressC(1000)).toBe(true)
    frames(200)
    expect(play.prone?.state).toMatch(/prone|crawling/)
    play.setWound(WOUND_PLAYER, 'none')
    play.pressC(2000)
    for (let i = 0; i < 1500 && play.prone?.state !== 'up'; i++) frames(1)
    expect(play.prone?.state).toBe('up')
  }, 300_000)
})

describe('a body about walks by its wounds', () => {
  it('to and fro, limping and dragging, its feet where they landed; with both legs gone it goes down and stays there', async () => {
    const { play, frames } = await open()
    const me = play.avatar!.root.position
    const { id } = play.others.filter(({ pair }) => !pair).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]!
    const skeleton = skeletonOf(id)
    const posed = pure.createPosedSkeleton(skeleton)
    const body: Body = {
      skeleton,
      read() {
        const { x, z, yaw } = play.others.find((other) => other.id === id && !other.pair)!
        const pose = play.shownPoseOf(id)!
        pure.poseSkeleton(skeleton, pose, posed)
        return { posed, pose, x, z, yaw }
      },
    }
    /** Walked straight only: the turn at each end is its own. */
    const straight = (count: number) => {
      const feet = follow(body)
      let yaw = body.read().yaw
      frames(count, () => {
        const now = body.read()
        if (Math.abs(now.yaw - yaw) < 1e-4) feet.step()
        yaw = now.yaw
      })
      return feet.result
    }
    play.toggleStroll()
    frames(90)
    const healthy = straight(60)
    play.setWound(WOUND_OTHER, 'leg_right')
    expect(play.woundsOf(id)!.capabilities.walk.gait).toBe('limp')
    frames(60)
    const limping = straight(120)
    console.log('npc healthy', healthy.metres, 'limp', limping.metres / 2, limping.jump, limping.slides.map(({ side, slid }) => `${side}${(slid * 1000).toFixed(0)}`).join(' '))
    expect(limping.metres / 2).toBeLessThan(healthy.metres * 0.9)
    expect(limping.slides.length).toBeGreaterThan(1)
    for (const { slid } of limping.slides) expect(slid).toBeLessThan(0.045)
    expect(limping.lowest).toBeGreaterThan(-0.002)
    play.setWound(WOUND_OTHER, 'both_legs_grave')
    play.toggleStroll()
    for (let i = 0; i < 1000 && play.layersOf(id)!.down !== 'lie'; i++) {
      frames(10)
      if (i % 20 === 0) await play.ready()
    }
    expect(play.layersOf(id)!.down).toBe('lie')
    frames(1200)
    expect(play.layersOf(id)!.down).toBe('lie')
    play.woundsOf(id)!.reset()
    for (let i = 0; i < 1500 && play.layersOf(id)!.down !== null; i++) frames(1)
    expect(play.layersOf(id)!.down).toBeNull()
  }, 300_000)
})

describe('the wounds of a body', () => {
  it('every place a blow can come with is a region of them, one it does not know too', () => {
    const wounds = createBodyWounds(skeletonOf('average_m'))
    for (const place of [undefined, 'face', 'jaw', 'chin', 'chest', 'stomach', 'trunk', 'ribsL', 'ribsR', 'thighL', 'thighR', 'shinL', 'footR', 'armL', 'armR', 'elsewhere']) expect(() => wounds.blow(place, 1), String(place)).not.toThrow()
    expect(wounds.capabilities.trunk.bent).toBeGreaterThan(0)
  })

  it('coming round from a knockout heals none; a full reset of the body heals them all', () => {
    const { vitals, limp } = woundedBodyOf(skeletonOf('average_m'))
    limp.wounds.set('leg_left_grave')
    vitals.take({ zone: 'head', force: 100, blocked: false })
    vitals.wake()
    expect(limp.wounds.capabilities.walk).toMatchObject({ gait: 'drag', side: 'L' })
    vitals.reset()
    expect(limp.wounds.capabilities.walk).toMatchObject({ gait: 'normal', side: null })
  })
})

describe('a mannequin of the range', () => {
  it('a bone of the leg broken by a round: it falls, gets up and drags that leg; healed by a full reset only', async () => {
    const target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0] })
    await target.ready
    const step = (seconds: number): void => {
      for (let t = 0; t < seconds; t += DT) target.update(DT)
    }
    const { avatar } = target
    avatar.root.updateMatrixWorld(true)
    const knee = avatar.mannequin.nodes.get('kneeL')!.getWorldPosition(new THREE.Vector3())
    const direction: Vec3 = [0, 0, -1]
    let isBroken = false
    for (let dx = -0.03; dx <= 0.03 && !isBroken; dx += 0.01) {
      avatar.root.updateMatrixWorld(true)
      const met = target.body.surfaceRay!({ origin: [knee.x + dx, knee.y - 0.12, 3], direction, maxDistance: 10 })
      if (!met) continue
      target.body.hit({ type: 'ballistic', point: met.point, part: met.part, direction, caliber: 9, energy: 500, mass: 7.5, ammo: 'fmj' })
      isBroken = target.down
    }
    expect(isBroken).toBe(true)
    for (let i = 0; i < 3000 && target.down; i++) target.update(DT)
    expect(target.down).toBe(false)
    expect(target.wounds.capabilities.walk).toMatchObject({ gait: 'drag', side: 'L' })
    expect(avatar.woundSpeed.walk).toBeLessThan(0.5)
    target.clear()
    step(3)
    expect(target.wounds.capabilities.walk.gait).toBe('normal')
    expect(avatar.woundSpeed.walk).toBe(1)
    target.dispose()
  }, 300_000)
})

/** Follows `body` only while it walks straight on: what the turns and the starts do is their own. */
const straightOn = (body: Body, frames: (count: number, each: () => void) => void) => (count: number) => {
  let feet = follow(body), walked = 0
  let last = body.read()
  const slides: { side: 'L' | 'R'; slid: number }[] = []
  let jump = 0, lowest = 0
  const keep = (): void => {
    const got = feet.result
    slides.push(...got.slides)
    jump = Math.max(jump, got.jump)
    lowest = Math.min(lowest, got.lowest)
    feet = follow(body)
    walked = 0
  }
  frames(count, () => {
    const now = body.read()
    const goes = Math.abs(now.yaw - last.yaw) < 1e-4 && Math.hypot(now.x - last.x, now.z - last.z) > 1e-5
    last = now
    if (!goes) return keep()
    if (++walked > 2) feet.step()
  })
  keep()
  return { slides, jump, lowest, slid: Math.max(0, ...slides.map(({ slid }) => slid)) }
}

describe.each([30, 60, 144])('at %i frames a second', (hz) => {
  const dt = 1 / hz
  it('a body about walks into a wound, over it and out of it with no jump of its joints, wherever the wound is', async () => {
    const { play, frames } = await open(dt)
    const me = play.avatar!.root.position
    const { id } = play.others.filter(({ pair }) => !pair).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]!
    const skeleton = skeletonOf(id), posed = pure.createPosedSkeleton(skeleton)
    const walks = straightOn({
      skeleton,
      read() {
        const { x, z, yaw } = play.others.find((other) => other.id === id && !other.pair)!
        const pose = play.shownPoseOf(id)!
        pure.poseSkeleton(skeleton, pose, posed)
        return { posed, pose, x, z, yaw }
      },
    }, frames)
    play.toggleStroll()
    frames(Math.round(1.5 * hz))
    const healthy = walks(10 * hz)
    // at 144 a foot left behind as the wound comes meets the hip's range within a frame
    const most = healthy.jump + (hz === 144 ? 8 : 4)
    for (const wound of ['leg_right', 'none', 'leg_left_grave', 'none', 'head', 'none', 'belly', 'none']) {
      play.setWound(WOUND_OTHER, wound)
      const got = walks(3 * hz)
      expect(got.jump, wound).toBeLessThan(most)
      expect(got.lowest, wound).toBeGreaterThan(-0.002)
    }
  }, 300_000)

  it.each(['KeyS', 'KeyA', 'KeyD', 'KeyS KeyA'])('the player going by %s with a hurt leg slides its feet no more than a healthy one', async (keys) => {
    const { play, frames, press } = await open(dt)
    const avatar = play.avatar!
    for (const code of keys.split(' ')) press('keydown', code)
    frames(Math.round(1.5 * hz))
    const walks = straightOn(playerOf(avatar), frames)
    const healthy = walks(3 * hz)
    expect(healthy.slides.length).toBeGreaterThan(2)
    for (const wound of ['leg_left', 'leg_right_grave', 'none']) {
      play.setWound(WOUND_PLAYER, wound)
      const comes = walks(hz)
      const got = walks(3 * hz)
      expect(comes.jump, wound).toBeLessThan(healthy.jump + 7)
      expect(got.jump, wound).toBeLessThan(healthy.jump + 5)
      expect(got.slides.length, wound).toBeGreaterThan(0)
      // (healed, it is the healthy walk again, whose own slide back varies by the step)
      if (wound !== 'none') expect(got.slid, wound).toBeLessThan(healthy.slid + 0.02)
      expect(got.lowest, wound).toBeGreaterThan(-0.002)
    }
  }, 300_000)
})
