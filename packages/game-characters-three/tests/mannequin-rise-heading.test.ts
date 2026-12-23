import type { ModuleHost } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { hipPlaceOf, hipYawOf, turnBetween } from './support/hip-yaw'
import { roomPhysics, suiteRoomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

/**
 * The hips across the end of a rise (owner, 2026-12-22: getting up turns the body over on the floor): the last frame on the floor and the first standing have them facing the same way and in the
 * same place, for the player (from its own eyes and from outside), a body standing about and a fighter of the bout; and from its own eyes the player ends looking where it looked before the fall.
 */
const open = (physics = roomPhysics()) => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics, THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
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
  // the host the room lends the module: what stands in the player's way comes in by it (`addBlocker`)
  let host: ModuleHost | null = null
  const attach = module.attach!.bind(module)
  module.attach = (lent) => {
    host = lent
    return attach(lent)
  }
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
  return { room, play, frames, settle, bodyOf, look, host: host as ModuleHost | null }
}

type Seam = { readonly turn: number; readonly slide: number; readonly after: number; readonly widest: number }

/**
 * Frames `down` answers true and the quarter of a second after: how far (radians, metres over the floor) the hips of `root` go from the last of them to the first after, how far from there in that
 * quarter, and the widest step of the hips in one frame of the rise (`rising`) and after it.
 */
const acrossTheRise = (run: ReturnType<typeof open>, root: () => THREE.Object3D, down: () => boolean, rising: () => boolean = down): Seam => {
  let yaw = Number.NaN
  let turn = Number.NaN
  let slide = Number.NaN
  let after = 0
  let widest = 0
  let up = 0
  const place = new THREE.Vector2()
  const landed = new THREE.Vector2()
  const last = new THREE.Vector2(Number.NaN, Number.NaN)
  const count = run.frames(3000, () => {
    const lying = down()
    hipPlaceOf(root(), place)
    if ((!lying || rising()) && !Number.isNaN(last.x)) widest = Math.max(widest, place.distanceTo(last))
    if (lying) yaw = hipYawOf(root())
    else if (up++ === 0) {
      turn = Math.abs(turnBetween(yaw, hipYawOf(root())))
      slide = place.distanceTo(last)
      landed.copy(place)
    } else after = Math.max(after, place.distanceTo(landed))
    last.copy(place)
      return up > 15
  })
  expect(count).toBeLessThan(3000)
  return { turn, slide, after, widest }
}

/** The hips may differ by the stance taken standing (a guard is bladed), never by the turn over on the floor (90 or 180 degrees). */
const CONTINUOUS = (20 * Math.PI) / 180
/** The most (metres) the hips go over the floor from the last frame down to the first standing: the body stands up where it got up. */
const SAME_PLACE = 0.05

beforeAll(warmPlay, WARM_PLAY_MS)

describe('the hips keep their heading and their place from the floor to the feet', () => {
  describe('the player', () => {
    // one room for the player's falls: each starts from the player standing, a second after the last
    let run: ReturnType<typeof open>
    beforeAll(async () => {
      run = open(suiteRoomPhysics())
      run.play.enter()
      await run.settle()
      // a step first: until the player moves the view is the one the area opened on, not the body's eyes
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
      run.frames(20)
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
      run.frames(40)
    }, WARM_PLAY_MS)
    afterAll(() => run.room.dispose())
    const fell = async (request: Parameters<typeof run.play.fallPlayer>[0]): Promise<void> => {
      for (let i = 0; i < 20 && !run.play.fallPlayer(request); i++) {
        run.frames(10)
        await run.settle()
      }
      expect(run.play.playerDown).not.toBeNull()
    }

    it.each([
      ['knocked out onto its back', 'first', { cause: 'knockout', direction: [0, -1] }],
      ['knocked out onto its back', 'third', { cause: 'knockout', direction: [0, -1] }],
      ['shoved down onto the seat', 'third', { cause: 'shove', direction: [0, -1], energy: 0.7 }],
    ] as const)('%s, seen in the %s person', async (_, mode, request) => {
      const { room, play, frames, look } = run
      room.setCameraMode(mode)
      frames(60)
      const before = look().yaw
      const from = play.avatar!.root.position.clone()
      await fell(request)
      const seam = acrossTheRise(run, () => play.avatar!.root, () => play.playerDown !== null, () => play.playerDown === 'rise')
      expect(seam.turn).toBeLessThan(CONTINUOUS)
      expect(seam.slide).toBeLessThan(SAME_PLACE)
      // the place went to where the hips got up, not the hips back to the place
      expect(play.avatar!.root.position.distanceTo(from)).toBeGreaterThan(0.3)
      // and it does not slide to its place just after, nor jump anywhere in the rise
      expect(seam.after).toBeLessThan(0.1)
      expect(seam.widest).toBeLessThan(SAME_PLACE)
      if (mode === 'first') expect(Math.abs(turnBetween(before, look().yaw))).toBeLessThan((3 * Math.PI) / 180)
    }, 300_000)

    it('knocked out with a wall beside: its place stops at the wall, and the hips come back to it without a jump', async () => {
      const { room, play, frames, host } = run
      room.setCameraMode('third')
      frames(60)
      const root = play.avatar!.root
      // a wall 0.4 m off its left side, closer than where the hips get up (half a metre that way: it rolls over to its left)
      const left = [Math.cos(root.rotation.y), -Math.sin(root.rotation.y)] as const
      const wall = root.position.x * left[0] + root.position.z * left[1] + 0.4
      const beyond = (x: number, z: number): number => x * left[0] + z * left[1] - wall
      const remove = host!.addBlocker!((x, z, radius) => beyond(x, z) > -radius)
      await fell({ cause: 'knockout', direction: [0, -1] })
      let deepest = -Infinity
      const seam = acrossTheRise(run, () => root, () => play.playerDown !== null, () => {
        deepest = Math.max(deepest, beyond(root.position.x, root.position.z))
        return play.playerDown === 'rise'
      })
      remove()
      // up to the wall (the player's radius from it), never into it
      expect(deepest).toBeLessThan(-0.2)
      expect(deepest).toBeGreaterThan(-0.38)
      expect(seam.slide).toBeLessThan(SAME_PLACE)
      expect(seam.after).toBeLessThan(0.1)
      expect(seam.widest).toBeLessThan(SAME_PLACE)
      // it stands where its place is, on its side of the wall
      const hips = hipPlaceOf(root, new THREE.Vector2())
      expect(beyond(hips.x, hips.y)).toBeLessThan(-0.15)
    }, 300_000)

    it('swept down from its own eyes: the view follows the head until the body is up, then comes back to the look', async () => {
      const { room, play, frames, look } = run
      room.setCameraMode('first')
      frames(60)
      const before = look().tilt
      await fell({ cause: 'sweep', direction: [0, -1], outcome: 'complete' })
      // the view goes where the head faces, within its limits (`fall-view.ts`: 25 degrees up, 60 down) and at a limited rate: it is not brought level while the body is still on the floor
      let widest = 0
      let highest = -Infinity
      let behind = 0
      frames(3000, () => {
        if (play.playerDown === null) return true
        const head = (play.avatar as unknown as MannequinAvatar).headElevation()
        const wanted = Math.max(-1.05, Math.min(0.436, head))
        const tilt = look().tilt
        highest = Math.max(highest, tilt)
        // the rate and the ease leave the view behind a head that moves: what counts is how long it stays apart from it
        behind = Math.abs(tilt - wanted) > 0.3 ? behind + 1 : 0
        widest = Math.max(widest, behind)
        return false
      })
      expect(highest).toBeGreaterThan(0.3)
      expect(widest / 60).toBeLessThan(0.5)
      // up: back to the player's own look
      frames(90)
      expect(Math.abs(look().tilt - before)).toBeLessThan(0.02)
    }, 300_000)
  })

  it('a body standing about knocked out', async () => {
    const id = 'tall_m'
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
    expect(seam.turn).toBeLessThan(CONTINUOUS)
    expect(seam.slide).toBeLessThan(SAME_PLACE)
    room.dispose()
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
    expect(seam.turn).toBeLessThan(CONTINUOUS)
    expect(seam.slide).toBeLessThan(SAME_PLACE)
    run.room.dispose()
  }, 300_000)
})
