import { skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS } from '@adatechnology/game-characters-undead'
import { BALANCE, BALANCE_DEFAULTS, CROWD_DEFAULTS, STATE, createStore, identityOf } from '@adatechnology/game-crowd'
import type { Corpse } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { STRIKE_STEP, animationsFor, createMannequinHorde, deathSlideOf, fallSideOf, playerSkeletonOf, sampleClip, strikeEnterOf, strikeReachOf } from '../src'
import type { HordeCrowd, MannequinHorde } from '../src'
import { CROSS_FADE } from '../src/test-area/mannequin-avatar'

/**
 * How the horde moves (revisões de naturalidade e anatomia da batalha, 2026-12-22), read from the poses it writes, with no GPU: each agent with its own phase and cadence (no horde in step),
 * every change of clip a fade from the pose it showed (no snap), the get-up its own clip at its own pace, the strike at the reach of the fist.
 * The crowd is a store written by hand: the drawing reads only the store and the corpses' ledger.
 */

const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const DT = 1 / 60

type Scene = { readonly store: ReturnType<typeof createStore>; readonly entries: { id: number; age: number; sink: number; data: Corpse }[]; readonly horde: MannequinHorde }

const sceneOf = async (agents: number): Promise<Scene> => {
  const store = createStore(agents + 2)
  const entries: Scene['entries'] = []
  const crowd: HordeCrowd = { store, corpses: { entries } }
  const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200 })
  await horde.warm()
  store.n = agents
  for (let i = 0; i < agents; i++) {
    store.identity[i] = identityOf(7, i)
    store.height[i] = 1
    store.x[i] = i * 2
    store.z[i] = 0
    store.balance[i] = BALANCE.STANDING
    store.state[i] = STATE.CHASE
  }
  return { store, entries, horde }
}

const FRAME = { camera: { x: 0, z: -10 }, viewYaw: Math.PI, target: null }

/** The largest move of any bone between two poses (metres, the body's own frame). */
const step = (a: Float64Array, b: Float64Array): number => {
  let worst = 0
  for (let k = 0; k < a.length; k += 3) worst = Math.max(worst, Math.hypot(a[k]! - b[k]!, a[k + 1]! - b[k + 1]!, a[k + 2]! - b[k + 2]!))
  return worst
}

describe('the horde: no two in step', () => {
  it('agents of the same body entering the run in the same frame at the same speed do not share their phase', async () => {
    const { store, horde } = await sceneOf(6)
    for (let i = 0; i < 6; i++) store.renderSpeed[i] = 4.6
    const shared = new Array<number>(5).fill(0)
    const frames = 120
    for (let f = 0; f < frames; f++) {
      horde.update(DT, FRAME)
      for (let i = 0; i < 5; i++) if (horde.poseOf(i) === horde.poseOf(i + 1)) shared[i]!++
    }
    expect(horde.clipOf(0)).toBe('run')
    // the old drawing: every agent the same sample every frame (`shared` = frames)
    for (const count of shared) expect(count / frames).toBeLessThan(0.5)
    horde.dispose()
  })
})

describe('the living among the horde: no two in step either', () => {
  it('civilians of the same body running at the same speed from the same frame do not share their phase (their id draws it)', async () => {
    const people = Array.from({ length: 6 }, (_, k) => ({ id: `civil-${k}`, k: 0, x: k * 2, z: 0, yaw: 0, vx: 0, vz: 4.6, state: 'flee' }))
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd: { store: createStore(1), corpses: { entries: [] } }, looks: [LOOK], civilians: () => people, drawDistance: 200, nearAll: 200 })
    await horde.warm()
    const shared = new Array<number>(5).fill(0)
    const frames = 120
    for (let f = 0; f < frames; f++) {
      horde.update(DT, FRAME)
      for (let i = 0; i < 5; i++) if (horde.civilianPoseOf(people[i]!) === horde.civilianPoseOf(people[i + 1]!)) shared[i]!++
    }
    expect(horde.civilianPoseOf(people[0]!)).not.toBeNull()
    for (const count of shared) expect(count / frames).toBeLessThan(0.5)
    horde.dispose()
  })
})

describe('the horde: every change of clip fades', () => {
  it('walk, run, strike, fall, get-up and run again: no frame moves a bone much more than the clips themselves do', async () => {
    const { store, entries, horde } = await sceneOf(1)
    const target = { x: 0, z: 0.8, alive: true }
    type Phase = { seconds: number; set: () => void; target?: boolean }
    const phases: Phase[] = [
      { seconds: 1, set: () => void (store.renderSpeed[0] = 1.3) },
      { seconds: 1, set: () => void (store.renderSpeed[0] = 4.6) },
      { seconds: 1, set: () => void (store.renderSpeed[0] = 0), target: true },
      { seconds: 2, set: () => ((store.balance[0] = BALANCE.FALLEN), (store.vx[0] = 0), (store.vz[0] = 0)) },
      { seconds: BALANCE_DEFAULTS.getUpSeconds, set: () => void (store.balance[0] = BALANCE.GETTING_UP) },
      { seconds: 1, set: () => ((store.balance[0] = BALANCE.STANDING), (store.renderSpeed[0] = 4.6)) },
    ]
    const clips: string[] = []
    const steps: number[] = []
    let last: Float64Array | null = null
    for (const phase of phases) {
      phase.set()
      for (let t = 0; t < phase.seconds - 1e-9; t += DT) {
        horde.update(DT, { ...FRAME, target: phase.target ? target : null })
        const now = Float64Array.from(horde.poseOf(0)!.position)
        clips.push(horde.clipOf(0))
        steps.push(last ? step(last, now) : 0)
        last = now
      }
    }
    expect([...new Set(clips)]).toEqual(['walk', 'run', 'strike', 'fall', 'rise'])
    // the fall's own largest step is the collapse right after it starts (off balance), inside the fade: read it from the knockout tables (a sample a frame at most)
    const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
    const animationOf = animationsFor(skeleton)
    let collapse = 0
    for (const clips of Object.values(pure.KNOCKOUT_CLIPS)) {
      const animation = animationOf(clips.down)!
      const table = sampleClip(skeleton, animation, Math.max(2, Math.ceil(animation.duration * 30)), false)
      for (let k = 1; k < table.frames.length; k++) collapse = Math.max(collapse, step(table.frames[k - 1]!.position, table.frames[k]!.position))
    }
    // each clip's own largest step, away from its changes (the frames of the fade excluded)
    const fadeFrames = Math.ceil(CROSS_FADE / DT) + 1
    const own = new Map<string, number>()
    const changes: number[] = []
    for (let f = 1; f < clips.length; f++) {
      if (clips[f] !== clips[f - 1]) changes.push(f)
      const since = f - (changes[changes.length - 1] ?? -fadeFrames)
      if (since >= fadeFrames) own.set(clips[f]!, Math.max(own.get(clips[f]!) ?? 0, steps[f]!))
    }
    own.set('fall', Math.max(own.get('fall') ?? 0, collapse))
    for (const at of changes) {
      const bound = Math.max(own.get(clips[at - 1]!) ?? 0, own.get(clips[at]!) ?? 0) * 1.25
      const worst = Math.max(...steps.slice(at, at + fadeFrames))
      expect(worst, `${clips[at - 1]} -> ${clips[at]} at frame ${at}`).toBeLessThan(bound)
    }
    // the death: the corpse falls from the pose the runner showed, not from a body standing at rest
    const running = Float64Array.from(horde.poseOf(0)!.position)
    store.n = 0
    entries.push({ id: 1, age: 0, sink: 0, data: { identity: store.identity[0]!, x: store.x[0]!, z: store.z[0]!, yaw: 0, height: 1, build: 1, missing: 0, color: 0, variant: 0, skin: 0, seed: 1, named: 0 } })
    horde.update(DT, FRAME)
    const corpse = horde.corpsePoseOf(1)
    expect(corpse).not.toBeNull()
    expect(step(running, corpse!.position)).toBeLessThan((own.get('run') ?? 0) * 1.25)
    horde.dispose()
  })
})

describe('the horde: a runner that dies goes down with its run', () => {
  it('is off balance at once (never upright 0.3 s) and its root goes on at the speed it died with, then slides to a stop', async () => {
    const { store, entries, horde } = await sceneOf(1)
    const speed = 4.6
    store.renderSpeed[0] = speed
    store.vz[0] = speed
    for (let t = 0; t < 1; t += DT) {
      store.z[0]! += speed * DT
      horde.update(DT, FRAME)
    }
    expect(horde.clipOf(0)).toBe('run')
    const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
    const pelvis = skeleton.index.get('pelvis')! * 3 + 1
    const standing = horde.poseOf(0)!.position[pelvis]!
    // the step it dies in moves it once more (the crowd kills after it moves): it dies there, and the ledger says where it comes to lie
    const x = store.x[0]!
    const z = store.z[0]! + speed * DT
    store.n = 0
    const way = deathSlideOf(speed, CROWD_DEFAULTS.numbers.corpseLandingSeconds, Number.POSITIVE_INFINITY).distance
    const entry = { id: 1, age: 0, sink: 0, data: { x, z: z + way, slid: way, yaw: 0, height: 1, build: 1, missing: 0, color: 0, variant: 0, skin: 0, seed: 1, named: 0, identity: store.identity[0]!, vx: 0, vz: speed } }
    entries.push(entry)
    let upright = 0
    let last = store.z[0]!
    const speeds: number[] = []
    for (let f = 0; f < 150; f++) {
      horde.update(DT, FRAME)
      entry.age += DT
      if (horde.corpsePoseOf(1)!.position[pelvis]! > standing * 0.9) upright = (f + 1) * DT
      const place = horde.corpsePlaceOf(1)!
      speeds.push((place.z - last) / DT)
      last = place.z
    }
    // the old drawing: the knockout clip from its start (0.24 s upright) after a fade from the run, the corpse still where it died
    expect(upright).toBeLessThan(0.12)
    // the root goes on at the speed of the run (no stop on death), never speeds up, and stops on the ground
    expect(speeds[0]!).toBeGreaterThan(speed * 0.9)
    for (let f = 1; f < speeds.length; f++) expect(speeds[f]!).toBeLessThanOrEqual(speeds[f - 1]! + 1e-6)
    expect(speeds[speeds.length - 1]!).toBe(0)
    const slid = last - z
    expect(slid).toBeGreaterThan(1)
    expect(slid).toBeLessThan(3.5)
    horde.dispose()
  })

  it('a slide the crowd stopped short against an obstacle is drawn from where it died to there, never past it', async () => {
    const { entries, horde } = await sceneOf(0)
    entries.push({ id: 1, age: 0, sink: 0, data: { x: 0, z: 0.9, slid: 0.9, yaw: 0, height: 1, build: 1, missing: 0, color: 0, variant: 0, skin: 0, seed: 1, named: 0, vx: 0, vz: 4.6 } })
    horde.update(DT, FRAME)
    expect(horde.corpsePlaceOf(1)!.z).toBeCloseTo(0, 9)
    for (let f = 0; f < 200; f++) {
      entries[0]!.age += DT
      horde.update(DT, FRAME)
      expect(horde.corpsePlaceOf(1)!.z).toBeLessThanOrEqual(0.9 + 1e-9)
    }
    expect(horde.corpsePlaceOf(1)!.z).toBeCloseTo(0.9, 9)
    horde.dispose()
  })

  it('the slide keeps the speed until the trunk lands, then brakes by friction to a stop', () => {
    expect(deathSlideOf(4, 0.3, 0.2).distance).toBeCloseTo(0.8, 9)
    const end = deathSlideOf(4, 0.3, 10)
    expect(end.moving).toBe(false)
    expect(deathSlideOf(4, 0.3, 0.3 + 4 / (0.6 * 9.81) - 0.01).moving).toBe(true)
    expect(end.distance).toBeCloseTo(1.2 + 16 / (2 * 0.6 * 9.81), 9)
  })
})

describe('the horde: the get-up is its own clip', () => {
  it('a body getting up plays the knockout get-up of the side it fell to, at the clip\'s own pace, and the crowd waits for it', async () => {
    const { store, horde } = await sceneOf(1)
    expect(horde.kinds[0]!.rises.length).toBe(3)
    // the crowd says the side as the body goes down (`store.fallSide`)
    store.fallSide[0] = fallSideOf(0, 0, 0, store.identity[0]!)
    store.balance[0] = BALANCE.FALLEN
    for (let t = 0; t < 1; t += DT) horde.update(DT, FRAME)
    store.balance[0] = BALANCE.GETTING_UP
    const seconds = 2
    const frames = Math.round(seconds / DT)
    for (let f = 0; f < frames; f++) horde.update(DT, FRAME)
    expect(horde.clipOf(0)).toBe('rise')
    const side = (['back', 'left', 'right'] as const)[store.fallSide[0]!]!
    const up = pure.KNOCKOUT_CLIPS[side].up
    const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
    const animationOf = animationsFor(skeleton)
    const animation = animationOf(up)!
    const table = sampleClip(skeleton, animation, Math.max(2, Math.ceil(animation.duration * 30)), false)
    const n = table.frames.length
    const expected: skinning.BonePose = table.frames[Math.min(n - 1, Math.round(((frames * DT) / animation.duration) * (n - 1)))]!
    // past the fade the pose is the get-up's own sample at the clip's own time (the old drawing squeezed 4.7 to 5 s of rising into 1.2)
    expect(step(expected.position, horde.poseOf(0)!.position)).toBeLessThan(1e-6)
    // the crowd lets the body go when the longest of the three rises is over: none is cut, whichever side it fell to
    const longest = Math.max(...Object.values(pure.KNOCKOUT_CLIPS).map((clips) => animationOf(clips.up)!.duration))
    expect(BALANCE_DEFAULTS.getUpSeconds).toBeCloseTo(longest, 9)
    horde.dispose()
  })
})

describe('the horde: the strike lands at the reach of the fist', () => {
  let reach = 0
  beforeAll(() => {
    for (const sex of ['male', 'female'] as const) {
      const skeleton = playerSkeletonOf({ sex })
      const animationOf = animationsFor(skeleton)
      for (const id of ['punch_right', 'jab']) {
        const animation = animationOf(id)!
        reach = Math.max(reach, strikeReachOf(skeleton, sampleClip(skeleton, animation, Math.ceil(animation.duration * 30), false)))
      }
    }
  })

  it('the fist reaches an arm\'s length, and the strike begins a step past it, inside the crowd\'s attack range', () => {
    expect(reach).toBeGreaterThan(0.5)
    expect(reach).toBeLessThan(0.85)
    expect(strikeEnterOf(reach) - reach).toBeCloseTo(STRIKE_STEP, 9)
    expect(strikeEnterOf(reach)).toBeLessThan(1.15)
  })

  it('a chaser 1.3 m from the target still runs; at 0.8 m it strikes', async () => {
    const { store, horde } = await sceneOf(1)
    store.renderSpeed[0] = 3
    store.x[0] = 0
    store.z[0] = 0
    for (let f = 0; f < 5; f++) horde.update(DT, { ...FRAME, target: { x: 0, z: 1.3, alive: true } })
    expect(horde.clipOf(0)).toBe('run')
    for (let f = 0; f < 5; f++) horde.update(DT, { ...FRAME, target: { x: 0, z: 0.8, alive: true } })
    expect(horde.clipOf(0)).toBe('strike')
    horde.dispose()
  })
})
