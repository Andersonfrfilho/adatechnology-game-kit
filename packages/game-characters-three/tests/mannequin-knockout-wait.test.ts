import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { ASSISTED_ACTIONS } from '../src/avatar/assisted'
import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { MANNEQUIN_AREA_ID, clearMannequinSkeletons, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * No life left puts a body down (an elder stood 50 s on a loaded page): the knockout waits for the clips it goes down with only (a few milliseconds each), never for a rise (seconds each):
 * the body lies on until the clips of its own came. While it waits the body does nothing more, and a clip that failed is asked again.
 */

const ID = 'elder_m'
/** Seconds from the fall's own clips being there to the body being down, at most. */
const LATE = 0.3
const FIRM = new Set(pure.fallClipIdsOf('knockout'))
/** The clips of its falls and every rise: a rise solved here solves the clip it gets up from with it. */
const isOfFalls = (clip: string): boolean => FIRM.has(clip) || isAnyRise(clip)
const isRise = (clip: string): boolean => /_tired_/.test(clip)
const isAnyRise = (clip: string): boolean => /get_up/.test(clip)
const DOWNS = pure.fallClipIdsOf('knockout').filter((clip) => !isAnyRise(clip))
/** The one it goes down with, thrown back by a jab from the front: it waits for no other. */
const OWN_DOWN = pure.KNOCKOUT_CLIPS.back.down
/** The most a joint of a body goes in a frame as it leaves the floor it lay on, metres. */
const RISE_STEP = 0.02
/** Seconds from a rise being there to the body being up, at most: what a knockout lies, its longest rise, and a little. */
const upWithin = (skeleton: pure.Skeleton): number =>
  pure.KNOCKOUT_LIE + Math.max(...[...FIRM].filter(isAnyRise).filter((clip) => pure.ground.groundKeysReady(skeleton, clip)).map((clip) => pure.ground.groundAnimationsOf(skeleton).find(({ id }) => id === clip)!.duration)) + 1
const readyOf = (skeleton: pure.Skeleton, ids: readonly string[]): readonly string[] => ids.filter((clip) => pure.ground.groundKeysReady(skeleton, clip))
const never = (_clip: string): boolean => false

/** A coordinator that fails the clips of `fail` (solved, never seeded), keeps those of `hold` until `release`, and leaves the rest to the area's own fallback. */
const clips = { fail: never as (clip: string) => boolean, hold: never as (clip: string) => boolean, holdStagings: false, pooled: false, asked: [] as { readonly clip: string; readonly body: string }[], held: [] as { readonly clip: string; readonly body: string; readonly free: () => void; readonly spoil: () => void }[] }
const release = (): void => {
  clips.hold = never
  clips.holdStagings = false
  for (const { free } of clips.held.splice(0)) free()
}
const bodyKey = (measures: unknown): string => JSON.stringify(measures)
/** Lets go of the held clips of one body only (the ones asked from now on are held still); `spoil`: they fail, never solved. */
const releaseOf = (skeleton: pure.Skeleton, how: 'free' | 'spoil' = 'free'): void => {
  const own = clips.held.filter(({ body }) => body === bodyKey(skeleton.measures))
  clips.held = clips.held.filter((held) => !own.includes(held))
  for (const held of own) held[how]()
}
const workers = {
  run: (_kind: unknown, input: unknown): Promise<unknown> => {
    const clip = (input as { clip?: string }).clip ?? ''
    clips.asked.push({ clip, body: bodyKey((input as { measures?: unknown }).measures) })
    if (clips.fail(clip)) return Promise.resolve({ clip: `failed:${clip}`, keys: [] })
    if (clips.hold(clip) || (clips.holdStagings && 'interaction' in (input as object))) return new Promise((resolve, reject) => void clips.held.push({ clip, body: bodyKey((input as { measures?: unknown }).measures), free: () => reject(new Error('released')), spoil: () => resolve({ clip: `failed:${clip}`, keys: [] }) }))
    return Promise.reject(new Error('no worker'))
  },
  stats: () => ({ workers: clips.pooled ? 1 : 0, lanes: {} }),
}

/** The room in the play mode, on skeletons with no key solved. `pooled`: with workers to solve them. `awaited` false: the mode's solves are not waited for (some are held). `felt`: the room's own view goes down with the player. */
const open = async ({ fail = never, hold = never, awaited = true, felt = false, pooled = false } = {}) => {
  Object.assign(clips, { fail, hold, holdStagings: false, pooled, asked: [], held: [] })
  clearMannequinSkeletons()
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
      ...(felt ? { knocked: (knock) => room.knockOutPlayer(knock), stood: () => room.standPlayer() } : {}),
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
  it('a body falls as soon as the fall has its own clips, its one-leg rises never there, and gets up firm', async () => {
    const run = await open()
    clips.hold = isRise
    const { play, until } = run
    expect(play.cast(ID, 'untrained')).toBe(true)
    const { skeleton } = play.npcOf(ID)!
    await knockOut(run)
    const fell = await until(() => isDown(run), () => pure.ground.groundKeysReady(skeleton, OWN_DOWN))
    expect(fell.readyAt).toBeGreaterThanOrEqual(0)
    expect((fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect(pure.fallReady(skeleton, 'knockout', undefined, pure.handednessOfLead(play.npcOf(ID)!.leadSide))).toBe(false)
    const firm = play.firmRises
    // (its rises are solved while it lies there)
    const up = await until(() => !isDown(run), () => readyOf(skeleton, [...FIRM].filter(isAnyRise)).length > 0)
    expect(up.readyAt).toBeGreaterThanOrEqual(0)
    expect((up.frames - up.readyAt) / 60).toBeLessThanOrEqual(upWithin(skeleton))
    expect(play.firmRises).toBe(firm + 1)
  }, 600_000)

  /** The joints of the body drawn under `name`, and the most any of them went since it was asked last. */
  const stepsOf = (joints: () => readonly THREE.Vector3[]): (() => number) => {
    let last: readonly THREE.Vector3[] | null = null
    return () => {
      const now = joints()
      const most = last ? Math.max(...now.map((at, i) => at.distanceTo(last![i]!))) : 0
      last = now
      return most
    }
  }
  const jointsOf = (root: () => THREE.Object3D): (() => THREE.Vector3[]) => () => ['pelvis', 'thoracic', 'head', 'kneeL', 'kneeR'].map((id) => root().getObjectByName(id)!.getWorldPosition(new THREE.Vector3()))

  it('a body falls with none of its rises there, lies on until they come, failed ones asked again, and gets up from where it lay', async () => {
    const run = await open({ hold: isAnyRise, awaited: false })
    const { play, room, frames, until } = run
    expect(play.cast(ID, 'untrained')).toBe(true)
    const { skeleton } = play.npcOf(ID)!
    await knockOut(run)
    const fell = await until(() => isDown(run), () => pure.ground.groundKeysReady(skeleton, OWN_DOWN))
    expect(fell.readyAt).toBeGreaterThanOrEqual(0)
    expect((fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect([...FIRM].filter(isAnyRise).some((clip) => pure.ground.groundKeysReady(skeleton, clip))).toBe(false)
    const joints = jointsOf(() => room.scene.getObjectByName(`play-${ID}`)!)
    const low = skeleton.measures.stature * 0.25
    // well past the seconds a knockout lies
    frames(Math.round((pure.KNOCKOUT_LIE + 2) * 60))
    // the solves on their way fail: they are asked again, and held again
    releaseOf(skeleton, 'spoil')
    expect(clips.held.some(({ body }) => body === bodyKey(skeleton.measures))).toBe(false)
    const step = stepsOf(joints)
    for (let i = 0; i < 300; i++) {
      frames(1)
      expect(play.npcOf(ID)!.kick.down).toBe('lie')
      expect(joints()[0]!.y).toBeLessThan(low)
      expect(joints()[2]!.y).toBeLessThan(low)
      expect(step()).toBeLessThan(RISE_STEP)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(clips.held.some(({ body }) => body === bodyKey(skeleton.measures))).toBe(true)
    clips.hold = never
    releaseOf(skeleton)
    await until(() => {
      const most = step()
      if (play.npcOf(ID)!.kick.down === 'lie') expect(most).toBeLessThan(RISE_STEP)
      return play.npcOf(ID)!.kick.down === 'rise'
    })
    for (let i = 0; i < 20; i++) {
      expect(step()).toBeLessThan(RISE_STEP)
      frames(1)
    }
    for (let i = 0; i < 1200 && isDown(run); i++) frames(1)
    expect(isDown(run)).toBe(false)
    expect(play.fightVitals(ID)!.state.knockedOut).toBe(false)
    expect(joints()[0]!.y).toBeGreaterThan(low * 1.5)
  }, 600_000)

  it('a body whose clips are all stuck in the line of a worker goes down all the same', async () => {
    const run = await open({ hold: isOfFalls, awaited: false })
    expect(run.play.cast(ID, 'untrained')).toBe(true)
    await knockOut(run)
    const { skeleton } = run.play.npcOf(ID)!
    const before = readyOf(skeleton, DOWNS).length
    const fell = await run.until(() => isDown(run), () => readyOf(skeleton, DOWNS).length > before)
    expect(fell.frames / 60).toBeLessThanOrEqual(0.5)
    // the one clip it needs, solved here, and never in the frame that reads the rate of its fall
    expect(readyOf(skeleton, DOWNS)).toHaveLength(before + 1)
    expect(fell.readyAt).toBeGreaterThanOrEqual(0)
    expect(fell.frames).toBeGreaterThan(fell.readyAt)
  }, 600_000)

  it('with workers its rises are asked for as it falls and not before, and a body whose rises never come is not left on the floor', async () => {
    const run = await open({ fail: isAnyRise, awaited: false, pooled: true })
    const { play, until } = run
    expect(play.cast(ID, 'untrained')).toBe(true)
    const { skeleton } = play.npcOf(ID)!
    const own = bodyKey(skeleton.measures)
    const rises = (): number => clips.asked.filter(({ clip, body }) => body === own && isAnyRise(clip)).length
    let before = 0
    await knockOut(run)
    await until(() => {
      if (isDown(run)) return true
      before = rises()
      return false
    })
    expect(before).toBe(0)
    await until(() => play.npcOf(ID)!.kick.down === 'lie')
    expect(rises()).toBeGreaterThan(0)
    const up = await until(() => !isDown(run))
    // asked again a few times, then it gets up by one solved here
    expect(rises()).toBeGreaterThan(2)
    expect(up.frames / 60).toBeLessThanOrEqual(upWithin(skeleton) + 5)
    expect(play.fightVitals(ID)!.state.knockedOut).toBe(false)
  }, 600_000)

  it('the player falls with none of its rises there, its view stays down with it until they come, and it gets up from where it lay', async () => {
    const run = await open({ hold: isAnyRise, awaited: false, felt: true })
    const { play, room, frames, until, avatar } = run
    await until(() => play.fallPlayer({ cause: 'knockout', direction: [0, -1] }))
    const { skeleton } = avatar()
    const joints = jointsOf(() => avatar().root)
    const low = skeleton.measures.stature * 0.25
    frames(Math.round((pure.KNOCKOUT_LIE + 2) * 60))
    const step = stepsOf(joints)
    for (let i = 0; i < 300; i++) {
      frames(1)
      expect(play.playerDown).toBe('lie')
      expect(room.playerKnockout?.down).toBe(true)
      expect(joints()[0]!.y).toBeLessThan(low)
      expect(step()).toBeLessThan(RISE_STEP)
    }
    clips.hold = never
    releaseOf(skeleton)
    await until(() => {
      const most = step()
      if (play.playerDown === 'lie') expect(most).toBeLessThan(RISE_STEP)
      return play.playerDown === 'rise'
    })
    expect(room.playerKnockout?.down).toBe(true)
    /** The most a joint goes in a frame, from the first of a rise on. */
    const riseSteps = (): number[] => Array.from({ length: 60 }, () => (frames(1), step()))
    expect(step()).toBeLessThan(RISE_STEP)
    const waited = riseSteps()
    for (let i = 0; i < 1200 && avatar().down; i++) frames(1)
    expect(avatar().down).toBe(false)
    frames(60)
    expect(room.playerKnockout?.down ?? false).toBe(false)
    // kept down all that time by one knockout, told once
    expect(room.log.entries({ type: 'player_knocked_out' })).toHaveLength(1)
    // the same rise after a fall that waited for nothing goes as this one went
    expect(play.fallPlayer({ cause: 'knockout', direction: [0, -1] })).toBe(true)
    for (let i = 0; i < 1200 && play.playerDown !== 'rise'; i++) {
      frames(1)
      step()
    }
    const plain = riseSteps()
    waited.forEach((went, i) => expect(went, `frame ${i}`).toBeLessThan(plain[i]! + 0.005))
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
    clips.fail = isOfFalls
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
      () => pure.ground.groundKeysReady(avatar().skeleton, OWN_DOWN),
    )
    expect(fell.readyAt).toBeGreaterThanOrEqual(0)
    expect((fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect(pure.fallReady(avatar().skeleton, 'knockout', undefined, 'right')).toBe(false)
  }, 600_000)

  it('the player knocked out on its feet walks, strikes and guards no more until it falls', async () => {
    const run = await open({ fail: isOfFalls })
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
    const run = await open({ fail: isOfFalls })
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
    const run = await open({ fail: isOfFalls, awaited: false })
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
