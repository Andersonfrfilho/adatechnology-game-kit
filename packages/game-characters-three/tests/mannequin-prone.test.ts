import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { PRONE_CLIPS, createProneDriver } from '../src/test-area/mannequin-prone'
import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import type { ProneView } from '../src/test-area/mannequin-prone'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The body on the floor under the player's keys (owner, 2026-12-20): the driver of the stance with clips made up (a lie-down of 2 s whose key at 1.2 s is the hands and knees, a 4 s rise whose key at
 * 3 s is the half crouch, the breath and the crawl), the handoff from a fall that ends lying, and the play mode's own keys.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))

// clips made up: only the fields the driver reads are there, hence the cast through unknown
const clip = (id: string, duration: number, postures: readonly [number, pure.ground.GroundPostureId][]): pure.ground.GroundAnimation =>
  ({
    id,
    duration,
    loop: id === PRONE_CLIPS.idle || id === PRONE_CLIPS.crawl,
    floor: 'body',
    keys: postures.map(([t, posture]) => ({ t, angles: {}, posture, between: false, holdUntil: 0, anchor: null, anchorAt: [0, 0], dynamic: false })),
  }) as unknown as pure.ground.GroundAnimation

const CLIPS: Record<string, pure.ground.GroundAnimation> = {
  [PRONE_CLIPS.lie]: clip(PRONE_CLIPS.lie, 2, [[0, 'stand'], [1.2, 'all_fours'], [2, 'prone_rest']]),
  [PRONE_CLIPS.rise]: clip(PRONE_CLIPS.rise, 4, [[0, 'prone_rest'], [3, 'crouch_half'], [4, 'stand']]),
  [PRONE_CLIPS.idle]: clip(PRONE_CLIPS.idle, 4, [[0, 'prone_rest'], [4, 'prone_rest']]),
  [PRONE_CLIPS.crawl]: clip(PRONE_CLIPS.crawl, 1.6, [[0, 'crawl_low'], [1.6, 'crawl_low']]),
}

const driverOf = (state: { moves: boolean; speed: number }, crawlReady = true) => {
  const views: (ProneView | null)[] = []
  const driver = createProneDriver({ skeleton: MAN, animationOf: (id) => CLIPS[id], speed: () => state.speed, moves: () => state.moves, tell: (view) => views.push(view), ready: () => true, crawlReady: () => crawlReady })
  const pose = pure.createPose(MAN)
  const run = (seconds: number, dt = 1 / 30): void => {
    for (let t = 0; t < seconds - 1e-9; t += dt) driver.source(pose, dt)
  }
  return { driver, views, run, pose }
}

describe('the driver of the body on the floor', () => {
  it('plays the clip of each state: lying down, the breath, the crawl by the keys, the rise, and gives the body back to the room', () => {
    const state = { moves: false, speed: 0 }
    const { driver, views, run } = driverOf(state)
    expect(driver.press(0, { running: false, crouched: false })).toEqual({ swallow: false })
    expect(driver.press(0.1, { running: false, crouched: false })).toEqual({ swallow: true })
    run(0.5)
    expect(driver.playing?.clip).toBe(PRONE_CLIPS.lie)
    run(1.7)
    expect(driver.playing?.clip).toBe(PRONE_CLIPS.idle)
    expect(driver.stance.state).toBe('prone')
    state.moves = true
    state.speed = 0.35
    run(0.2)
    expect(driver.playing?.clip).toBe(PRONE_CLIPS.crawl)
    expect(views.at(-1)).toMatchObject({ depth: 1, speed: pure.PRONE_RULES.crawlSpeed })
    state.moves = false
    run(0.2)
    expect(driver.playing?.clip).toBe(PRONE_CLIPS.idle)
    driver.press(5, { running: false, crouched: false })
    run(0.5)
    expect(driver.playing?.clip).toBe(PRONE_CLIPS.rise)
    expect(views.at(-1)!.depth).toBeLessThan(1)
    run(3.6)
    expect(driver.stance.state).toBe('up')
    expect(driver.playing).toBeNull()
    expect(views.at(-1)).toBeNull()
  })

  it('the eye goes down with the lie-down (the depth grows) and up with the rise, and the crouch it was given is the one it keeps', () => {
    const { driver, views, run } = driverOf({ moves: false, speed: 0 })
    driver.press(0, { running: false, crouched: true })
    driver.press(0.1, { running: false, crouched: true })
    run(1.9)
    const down = views.filter((view): view is ProneView => view !== null).map((view) => view.depth)
    expect(down[0]).toBeLessThan(0.1)
    expect(down.at(-1)!).toBeGreaterThan(0.9)
    for (let i = 1; i < down.length; i++) expect(down[i]!).toBeGreaterThanOrEqual(down[i - 1]! - 1e-9)
    expect(views.at(-1)!.crouched).toBe(true)
    run(0.5)
    driver.press(5, { running: false, crouched: true })
    run(1)
    const up = views.filter((view): view is ProneView => view !== null).slice(-30).map((view) => view.depth)
    for (let i = 1; i < up.length; i++) expect(up[i]!).toBeLessThanOrEqual(up[i - 1]! + 1e-9)
    // a rise that ends crouched stops at the half crouch key (3 s), not at the stand
    run(2.1)
    expect(driver.stance.state).toBe('up')
  })

  it('takes a press with the crawl not solved yet, and a body that moves then lies still: the breath is drawn and the room is not told to walk it', () => {
    const state = { moves: true, speed: 0 }
    const { driver, views, run } = driverOf(state, false)
    driver.press(0, { running: false, crouched: false })
    expect(driver.press(0.1, { running: false, crouched: false })).toEqual({ swallow: true })
    run(2.3)
    expect(driver.stance.state).toBe('crawling')
    expect(driver.playing?.clip).toBe(PRONE_CLIPS.idle)
    expect(views.at(-1)!.speed).toBe(0)
  })

  it('takes a fall that ended on the hands and knees from the key of the hands and knees, and one that ended lying as lying', () => {
    const fours = driverOf({ moves: false, speed: 0 })
    fours.driver.takeOver('all_fours')
    fours.run(0.1)
    expect(fours.driver.playing).toMatchObject({ clip: PRONE_CLIPS.lie })
    expect(fours.driver.playing!.t).toBeGreaterThanOrEqual(1.2)
    fours.run(0.9)
    expect(fours.driver.stance.state).toBe('prone')
    const flat = driverOf({ moves: false, speed: 0 })
    flat.driver.takeOver(null)
    flat.run(0.1)
    expect(flat.driver.stance.state).toBe('prone')
    expect(flat.driver.playing?.clip).toBe(PRONE_CLIPS.idle)
  })

  it('takes no press while its clips are not solved, and says so when one is missing', () => {
    const driver = createProneDriver({ skeleton: MAN, animationOf: () => undefined, speed: () => 0, moves: () => false, tell: () => undefined, ready: () => false })
    expect(driver.press(0, { running: false, crouched: false })).toEqual({ swallow: false })
    expect(driver.press(0.1, { running: false, crouched: false })).toEqual({ swallow: false })
    expect(driver.stance.state).toBe('up')
    const broken = createProneDriver({ skeleton: MAN, animationOf: () => undefined, speed: () => 0, moves: () => false, tell: () => undefined, ready: () => true })
    broken.press(0, { running: false, crouched: false })
    broken.press(0.1, { running: false, crouched: false })
    expect(() => broken.source(pure.createPose(MAN), 1 / 30)).toThrow(/no ground clip/)
  })
})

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
  return { room, play, frames, settle }
}

describe('the play mode on the floor', () => {
  it('a push from behind that fells the player ends lying (the player\'s from there); C C lies it down, leaving the mode puts it back on its feet', async () => {
    const { room, play, frames, settle } = open()
    play.enter(undefined, { crowd: false })
    await settle()
    // the clips of lying down and the crawl are solved off the frame, a few frames at a time
    for (let i = 0; i < 4000 && !play.prone?.ready; i++) {
      frames(10)
      await play.ready()
    }
    expect(play.prone?.ready).toBe(true)
    const yaw = (room.avatar as unknown as { root: THREE.Object3D }).root.rotation.y
    expect(play.pushPlayer({ away: [Math.sin(yaw), Math.cos(yaw)], energy: 6, cause: 'shove' })).toBe('fall')
    frames(900, () => play.prone?.state === 'prone' || play.prone?.state === 'crawling')
    expect(play.playerDown).toBeNull()
    expect(play.prone?.state).toBe('prone')
    // on the floor, C gets it up
    expect(play.pressC(10)).toBe(true)
    expect(play.prone?.state).toBe('rising')
    frames(1200, () => play.prone?.state === 'up')
    expect(play.prone?.state).toBe('up')
    // C C lies it down; the old body (leaving the mode) puts the machine back
    expect(play.pressC(20)).toBe(false)
    expect(play.pressC(20.1)).toBe(true)
    expect(play.prone?.state).toBe('lying')
    play.exit()
    play.enter(undefined, { crowd: false })
    await settle()
    expect(play.prone?.state).toBe('up')
  }, 600000)
})

describe('the stance from every state on its feet (owner, 2026-12-20: with the guard armed by a click, C waited for the combat base to end and C C did not lie down)', () => {
  it('C crouches the legs at once with the guard up, and C C lies the body down from standing, walking, running, in guard and after a blow', async () => {
    const { room, play, frames, settle } = open()
    play.enter(undefined, { crowd: false })
    await settle()
    for (let i = 0; i < 4000 && !play.prone?.ready; i++) {
      frames(10)
      await play.ready()
    }
    expect(play.prone?.ready).toBe(true)
    const body = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
    const pelvisY = (): number => body().mannequin.nodes.get('pelvis')!.getWorldPosition(new THREE.Vector3()).y
    const key = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init }))
    // the double press is by the wall clock of the key's time stamp: two single presses are told apart by a real pause
    const apart = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 350))
    const tap = (init: KeyboardEventInit = {}): void => {
      key('keydown', 'KeyC', init)
      frames(3)
      key('keyup', 'KeyC', init)
    }
    const doubleTap = (init: KeyboardEventInit = {}): void => {
      tap(init)
      frames(4)
      tap(init)
    }
    const getUp = async (): Promise<void> => {
      // a press while it goes down is kept from the room and does nothing: it gets up from lying
      frames(600, () => play.prone?.state === 'prone' || play.prone?.state === 'crawling')
      await apart()
      tap()
      frames(1500, () => play.prone?.state === 'up')
      expect(play.prone?.state).toBe('up')
      frames(60)
      await apart()
    }
    frames(60)
    const standing = pelvisY()
    // one C with the guard armed (`guard(true)`, what the room's right button does with bare hands): the legs crouch within a quarter of a second, as they do without the guard
    tap()
    frames(15)
    const bare = pelvisY()
    await apart()
    tap()
    frames(90)
    await apart()
    body().guard(true)
    frames(20)
    expect(body().fight.guarding).toBe(true)
    tap()
    frames(15)
    const guarded = pelvisY()
    expect(bare).toBeLessThan(standing - 0.04)
    expect(guarded).toBeLessThan(standing - 0.04)
    expect(Math.abs(guarded - bare)).toBeLessThan(0.08)
    await apart()
    tap()
    frames(90)
    await apart()
    // C C in guard lies down at once, the guard let go
    doubleTap()
    expect(play.prone?.state).toBe('lying')
    frames(10)
    expect(body().down).toBe(true)
    body().guard(false)
    await getUp()
    // standing still
    frames(30)
    doubleTap()
    expect(play.prone?.state).toBe('lying')
    await getUp()
    // walking
    key('keydown', 'KeyW')
    frames(60)
    doubleTap()
    expect(play.prone?.state).toBe('lying')
    key('keyup', 'KeyW')
    await getUp()
    // running: a dive
    key('keydown', 'ShiftLeft', { shiftKey: true })
    key('keydown', 'KeyW', { shiftKey: true })
    frames(120)
    doubleTap({ shiftKey: true })
    expect(play.prone?.state).toBe('lying')
    expect(play.prone?.diving).toBe(true)
    key('keyup', 'ShiftLeft')
    key('keyup', 'KeyW')
    await getUp()
    // after a blow
    play.act('jab')
    frames(6)
    doubleTap()
    expect(play.prone?.state).toBe('lying')
  }, 900000)
})

describe('getting up from the floor (owner, 2026-12-20: "depois de levantar completamente ele agacha e volta novamente")', () => {
  it('a body that lay down from its feet ends the rise standing and stays standing: the pelvis does not dip in the 2 s after, lying still or crawling', async () => {
    const { room, play, frames, settle } = open()
    play.enter(undefined, { crowd: false })
    await settle()
    for (let i = 0; i < 4000 && !play.prone?.ready; i++) {
      frames(10)
      await play.ready()
    }
    expect(play.prone?.ready).toBe(true)
    const body = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
    const pelvisY = (): number => body().mannequin.nodes.get('pelvis')!.getWorldPosition(new THREE.Vector3()).y
    const key = (type: 'keydown' | 'keyup', code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }))
    const apart = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 350))
    const tap = (): void => {
      key('keydown', 'KeyC')
      frames(3)
      key('keyup', 'KeyC')
    }
    frames(60)
    const standing = pelvisY()
    for (const crawl of [false, true]) {
      await apart()
      tap()
      frames(4)
      tap()
      expect(play.prone?.state).toBe('lying')
      frames(900, () => play.prone?.state === 'prone')
      if (crawl) {
        key('keydown', 'KeyW')
        frames(900, () => play.prone?.state === 'crawling')
        frames(60)
      }
      await apart()
      tap()
      expect(play.prone?.state).toBe('rising')
      if (crawl) key('keyup', 'KeyW')
      frames(1500, () => play.prone?.state === 'up')
      expect(play.prone?.state).toBe('up')
      // from the first frame on its feet to 2 s after: it never goes under the standing height by more than a breath
      let lowest = Infinity
      frames(120, () => {
        lowest = Math.min(lowest, pelvisY())
      })
      expect(lowest, crawl ? 'getting up from the crawl' : 'getting up from lying still').toBeGreaterThan(standing - 0.03)
      await apart()
    }
    // crouched before C C: the rise ends in the crouch (the half crouch key) and goes on crouched: the pelvis never comes up to the standing height
    tap()
    frames(90) // the crouch settles (0.49 m) before it is the reference
    const crouched = pelvisY()
    expect(crouched).toBeLessThan(standing - 0.2)
    await apart()
    tap()
    frames(4)
    tap()
    expect(play.prone?.state).toBe('lying')
    frames(900, () => play.prone?.state === 'prone')
    await apart()
    tap()
    let highest = -Infinity
    frames(1500, () => {
      highest = Math.max(highest, pelvisY())
      return play.prone?.state === 'up'
    })
    expect(play.prone?.state).toBe('up')
    frames(120, () => {
      highest = Math.max(highest, pelvisY())
    })
    expect(highest, 'getting up from lying that began crouched').toBeLessThan(standing - 0.15)
    expect(pelvisY()).toBeLessThan(standing - 0.2)
  }, 900000)
})
