import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { ASSISTED_ACTIONS } from '../src/avatar/assisted'
import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { MANNEQUIN_AREA_ID, clearMannequinSkeletons, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * No life left puts a body down (an elder stood 50 s on a loaded page): the knockout waits for the fall's own clips only, never for its one-leg rises, which may come by the rise or
 * not at all. While it waits the body does nothing more, and a clip that failed is asked again.
 */

const ID = 'elder_m'
/** Seconds from the fall's own clips being there to the body being down, at most. */
const LATE = 0.3
const FIRM = new Set(pure.fallClipIdsOf('knockout'))
const isFirm = (clip: string): boolean => FIRM.has(clip)
const isRise = (clip: string): boolean => /_tired_/.test(clip)
const never = (_clip: string): boolean => false

/** A coordinator that fails the clips of `fail` (solved, never seeded), keeps those of `hold` until `release`, and leaves the rest to the area's own fallback. */
/** Every ground clip the coordinator was asked for: whose body (its measures), at what priority. */
const asked: { readonly body: string; readonly clip: string; readonly priority: number }[] = []
/** `workers` > 0: the coordinator says it has workers, and answers each ground clip at once with keys of its own (nothing is solved here). */
const pool = { workers: 0 }
const clips = { fail: never as (clip: string) => boolean, hold: never as (clip: string) => boolean, holdStagings: false, held: [] as (() => void)[] }
const release = (): void => {
  clips.hold = never
  clips.holdStagings = false
  for (const free of clips.held.splice(0)) free()
}
const workers = {
  stats: () => ({ workers: pool.workers, lanes: { sim: 0, build: pool.workers, background: 0 } }),
  run: (kind: unknown, input: unknown): Promise<unknown> => {
    const clip = (input as { clip?: string }).clip ?? ''
    const { id, priority } = kind as { id: string; priority: number }
    if (id === pure.groundKeysKind.id) asked.push({ body: JSON.stringify((input as { measures: unknown }).measures), clip, priority })
    if (clips.fail(clip)) return Promise.resolve({ clip: `failed:${clip}`, keys: [] })
    if (clips.hold(clip) || (clips.holdStagings && 'interaction' in (input as object))) return new Promise((_, reject) => void clips.held.push(() => reject(new Error('released'))))
    return Promise.reject(new Error('no worker'))
  },
}

/** The room in the play mode, on skeletons with no key solved. `awaited` false: the mode's solves are not waited for (some are held). */
const open = async ({ fail = never, hold = never, awaited = true } = {}) => {
  Object.assign(clips, { fail, hold, holdStagings: false, held: [] })
  clearMannequinSkeletons()
  asked.length = 0
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false, workers: workers as never })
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
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
  }
  play.enter()
  frames(40)
  if (awaited) {
    const ready = play.ready()
    frames(1)
    await ready
  }
  /** Frames until `done`, the solves running between them; how many, and the frame `there` first held. */
  const until = async (done: () => boolean, there: () => boolean = () => false): Promise<{ frames: number; readyAt: number }> => {
    let readyAt = -1
    for (let i = 1; i <= 20_000; i++) {
      frames(1)
      if (readyAt < 0 && there()) readyAt = i
      if (done()) return { frames: i, readyAt }
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    throw new Error('never')
  }
  const body = () => play.others.find((other) => other.id === ID && !other.pair)!
  /** The player `at` metres in front of the body, looking at it. */
  const standAt = (at: number): void => room.look([body().x + Math.sin(body().yaw) * at, 1.6, body().z + Math.cos(body().yaw) * at], [body().x, 1.2, body().z])
  const mouseGuard = (): void => void dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
  return { room, dom, play, frames, until, body, standAt, mouseGuard, avatar: () => room.avatar as unknown as MannequinAvatar }
}
type Opened = Awaited<ReturnType<typeof open>>

/** The body takes a jab with next to no life left, one after the other until one knocks it out. `when`: only then is it thrown (meanwhile the body is kept whole). */
const knockOut = async ({ play, until, standAt }: Opened, when: () => boolean = () => true): Promise<void> => {
  const vitals = () => play.fightVitals(ID)!
  let waited = 0
  await until(() => {
    if (vitals().state.knockedOut) return true
    vitals().state.stun = 0
    if (!when()) vitals().state.health = vitals().maxHealth
    else if (waited <= 0) {
      vitals().state.health = 0.1
      standAt(0.4)
      play.act('jab')
      waited = 40
    }
    waited--
    return false
  })
}

const isDown = ({ play }: Opened): boolean => play.npcOf(ID)!.kick.down !== null

describe('a knockout waiting for its clips', () => {
  afterEach(() => void (pool.workers = 0))

  it('the knockout clips of every body about are asked before any blow, a worker left free, once each; a blow asks the rest of its falls first', async () => {
    pool.workers = 4
    // held: the coordinator answers none of them
    const run = await open({ hold: () => true, awaited: false })
    const { play, frames } = run
    const knockout = pure.fallClipIdsOf('knockout')
    const bodies = play.others.filter((other) => !other.pair)
    const ahead = (): typeof asked => asked.filter((ask) => ask.priority === pure.groundKeysKind.priority + 1)
    frames(120)
    // the player's knockout first, and of the bodies about no more in flight than leaves a worker free
    expect(ahead().length).toBe(knockout.length + 3)
    // each answer lets the next one be asked, until every body about has its knockout's asked
    for (let i = 0; i < 200; i++) {
      for (const free of clips.held.splice(0)) free()
      await new Promise((resolve) => setTimeout(resolve, 0))
      frames(1)
    }
    for (const other of bodies) {
      const { skeleton } = play.npcOf(other.id)!
      const body = JSON.stringify(skeleton.measures)
      expect(asked.filter((ask) => ask.body === body && knockout.includes(ask.clip)).map((ask) => ask.clip).sort(), other.id).toEqual([...knockout].sort())
    }
  }, 600_000)

  it('a body struck has its clips asked ahead of the kind, none of those on their way asked twice', async () => {
    pool.workers = 4
    const run = await open({ hold: () => true, awaited: false })
    const { play, frames, standAt } = run
    expect(play.cast(ID, 'untrained')).toBe(true)
    frames(120)
    const body = JSON.stringify(play.npcOf(ID)!.skeleton.measures)
    const struck = (): typeof asked => asked.filter((ask) => ask.body === body && ask.priority === pure.groundKeysKind.priority + 2)
    expect(struck()).toEqual([])
    // a jab every so often until one lands
    for (let i = 0; i < 600 && struck().length === 0; i++) {
      if (i % 60 === 0) {
        standAt(0.4)
        play.act('jab')
      }
      frames(1)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(struck().length).toBeGreaterThan(0)
    const keys = asked.filter((ask) => ask.body === body).map((ask) => ask.clip)
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([])
  }, 600_000)

  it('a body falls as soon as the fall has its own clips, its one-leg rises never there, and gets up firm', async () => {
    const run = await open()
    clips.hold = isRise
    const { play, frames, until } = run
    expect(play.cast(ID, 'untrained')).toBe(true)
    const { skeleton } = play.npcOf(ID)!
    await knockOut(run)
    const fell = await until(() => isDown(run), () => pure.fallReady(skeleton, 'knockout'))
    expect(fell.readyAt < 0 ? 0 : (fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect(pure.fallReady(skeleton, 'knockout', undefined, pure.handednessOfLead(play.npcOf(ID)!.leadSide))).toBe(false)
    const firm = play.firmRises
    for (let i = 0; i < 3600 && isDown(run); i++) frames(1)
    expect(isDown(run)).toBe(false)
    expect(play.firmRises).toBe(firm + 1)
  }, 600_000)

  it('its one-leg rise that comes by the rise is the one it gets up by', async () => {
    const run = await open()
    clips.hold = isRise
    const { play, until } = run
    expect(play.cast(ID, 'untrained')).toBe(true)
    const { skeleton, leadSide } = play.npcOf(ID)!
    await knockOut(run)
    await until(() => isDown(run))
    const firm = play.firmRises
    release()
    await until(() => !isDown(run))
    expect(pure.fallReady(skeleton, 'knockout', undefined, pure.handednessOfLead(leadSide))).toBe(true)
    expect(play.firmRises).toBe(firm)
  }, 600_000)

  it('a fighter out while it strikes strikes, walks and defends no more, and a clip that failed is asked again until it falls', async () => {
    const run = await open()
    clips.fail = isFirm
    const { play, frames, until, body, standAt, mouseGuard } = run
    expect(play.cast(ID, 'fighter', 'block')).toBe(true)
    standAt(1.6)
    mouseGuard()
    frames(30)
    // knocked out as it throws its own jab (a body committed to its blow takes the player's)
    const near = play.strikeReach('jab') - 0.1
    let waited = 0
    await until(() => {
      const vitals = play.fightVitals(ID)!
      if (vitals.state.knockedOut) return true
      vitals.state.stun = 0
      if (waited-- <= 0) {
        vitals.state.health = 0.1
        standAt(near)
        if (play.blowFrom(ID, 'jab')) play.act('jab')
        waited = 90
      }
      return false
    })
    frames(1)
    const stood = { x: body().x, z: body().z }
    const blow = play.npcOf(ID)!.lastBlow
    for (let i = 0; i < 180; i++) {
      if (i % 40 === 0) play.act('jab')
      frames(1)
      expect(play.npcOf(ID)!.striking).toBeNull()
      expect(play.npcOf(ID)!.state).not.toBe('reacting')
      expect(Math.hypot(body().x - stood.x, body().z - stood.z)).toBeLessThan(0.02)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(play.npcOf(ID)!.lastBlow).toBe(blow)
    expect(isDown(run)).toBe(false)
    clips.fail = never
    await until(() => isDown(run))
  }, 600_000)

  it('the player falls as soon as the fall has its own clips, its one-leg rises never there', async () => {
    const run = await open({ hold: isRise, awaited: false })
    const { play, until, avatar } = run
    const request = { cause: 'knockout', direction: [0, -1] } as const
    let fallen = false
    const fell = await until(
      () => (fallen ||= play.fallPlayer(request)),
      () => pure.fallReady(avatar().skeleton, 'knockout'),
    )
    expect((fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect(pure.fallReady(avatar().skeleton, 'knockout', undefined, 'right')).toBe(false)
  }, 600_000)

  it('the player knocked out on its feet walks, strikes and guards no more until it falls', async () => {
    const run = await open({ fail: isFirm })
    const { room, play, frames, until, body, standAt, avatar } = run
    expect(play.cast(ID, 'fighter', 'block')).toBe(true)
    const place = () => [room.playerPosition[0]!, room.playerPosition[2]!] as const
    const walked = (from: readonly [number, number]): number => Math.hypot(place()[0] - from[0], place()[1] - from[1])
    const key = (type: 'keydown' | 'keyup'): void => void window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyS', bubbles: true }))
    // the keys walk it while it has its life
    standAt(2)
    let from = place()
    key('keydown')
    frames(30)
    key('keyup')
    frames(30)
    expect(walked(from)).toBeGreaterThan(0.2)
    // the fighter's jab takes what is left of its life as the player throws its own into the air, looking aside
    const near = play.strikeReach('jab') - 0.1
    let waited = 0
    let since = 0
    await until(() => {
      if (play.fightVitals('player')!.state.knockedOut) return true
      if (waited-- <= 0) {
        play.fightVitals('player')!.state.health = 0.1
        standAt(near)
        waited = 240
        since = play.blowFrom(ID, 'jab') ? 0 : Number.NaN
      }
      if (++since === 8) {
        const [x, y, z] = [room.playerPosition[0]!, room.playerPosition[1]!, room.playerPosition[2]!]
        room.look([x, y, z], [x + Math.cos(body().yaw), y, z - Math.sin(body().yaw)])
        play.act('jab')
      }
      return false
    })
    frames(2)
    expect(avatar().fight.state).not.toBe('strike')
    expect(avatar().guard(true)).toBe(false)
    expect(avatar().fight.guarding).toBe(false)
    expect(avatar().strike('jab')).toBeNull()
    expect(play.act('jab')).toBe(false)
    from = place()
    key('keydown')
    for (let i = 0; i < 60; i++) {
      frames(1)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(walked(from)).toBeLessThan(0.02)
    key('keyup')
    expect(avatar().down).toBe(false)
    clips.fail = never
    await until(() => avatar().down)
    expect(avatar().limp).toBe(false)
    expect(avatar().prone()).toBeNull()
  }, 600_000)

  it('the player knocked out plays no assisted action, asked before the knockout or after it', async () => {
    const run = await open({ fail: isFirm })
    const { play, frames, until, standAt } = run
    expect(play.cast(ID, 'fighter', 'block')).toBe(true)
    const action = ASSISTED_ACTIONS[ASSISTED_ACTIONS.length - 1]!.id
    standAt(play.strikeReach('jab') - 0.1)
    frames(2)
    // asked while it has its life, its staging still on the way
    clips.holdStagings = true
    expect(play.act(action)).toBe(true)
    expect(play.action).toBeNull()
    let waited = 0
    await until(() => {
      if (play.fightVitals('player')!.state.knockedOut) return true
      if (waited-- <= 0) {
        play.fightVitals('player')!.state.health = 0.1
        if (play.blowFrom(ID, 'jab')) waited = 240
      }
      return false
    })
    release()
    for (let i = 0; i < 120; i++) {
      frames(1)
      expect(play.action).toBeNull()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(play.act(action)).toBe(false)
    expect(play.action).toBeNull()
  }, 600_000)

  it('left and entered again, the player knocked out still has a failed clip asked again, and falls', async () => {
    const run = await open({ fail: isFirm, awaited: false })
    const { play, frames, until, avatar } = run
    const knock = async (): Promise<void> => {
      expect(play.cast(ID, 'fighter', 'block')).toBe(true)
      run.standAt(play.strikeReach('jab') - 0.1)
      let waited = 0
      await until(() => {
        if (play.fightVitals('player')!.state.knockedOut) return true
        if (waited-- <= 0) {
          play.fightVitals('player')!.state.health = 0.1
          if (play.blowFrom(ID, 'jab')) waited = 240
        }
        return false
      })
    }
    // a minute open before the first knockout: the last ask of the clips is that far on the mode's clock
    frames(3600)
    await knock()
    frames(2)
    play.exit()
    play.enter()
    frames(40)
    await knock()
    frames(60)
    expect(avatar().down).toBe(false)
    clips.fail = never
    const fell = await until(() => avatar().down)
    expect(fell.frames / 60).toBeLessThan(30)
  }, 600_000)
})
