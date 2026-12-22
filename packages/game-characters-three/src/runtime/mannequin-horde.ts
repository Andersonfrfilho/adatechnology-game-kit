import { CORPSE_SINK_DEPTH, skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { BALANCE, STATE } from '@adatechnology/game-crowd'
import type { Corpse, CrowdStore } from '@adatechnology/game-crowd'

import { defaultHairOf } from '../mannequin'
import type { HairStyle, MannequinColors } from '../mannequin'
import { createMannequinCrowd } from '../mannequin-gpu'
import type { CrowdBody, CrowdLook, CrowdSolve, MannequinClothes, MannequinCrowd } from '../mannequin-gpu'
import { naturalSpeedOf } from '../test-area/mannequin-avatar'
import type { THREE_NS, Three } from '../three'
import { animationsFor, askGroundKeys, playerSkeletonOf, solveHere } from './player-mannequin'

/**
 * The horde of `game-crowd` drawn as mannequins on the GPU (owner, 2026-12-21: "o boneco novo é o único corpo"; spec of the hordes, 2026-12-20). This file only draws: the crowd decides where
 * each agent goes, whom it chases and when it attacks; each agent is a body of the mannequin crowd (`createMannequinCrowd`: one bake per kind of body, off the frame, every body of a kind in one
 * draw call per surface) posed by what the store says it does:
 * - on its feet, by its speed (`renderSpeed`): the rest, the walk or the run of the body's catalogue, at the rate that keeps its feet on the floor (`naturalSpeedOf`);
 * - chasing with the target within reach (in at 1.6 m, out at 2.2 m: the attack pose of `game-crowd-three`), or grabbing: a strike of the catalogue (the cross or the jab) looped;
 * - knocked down (`BALANCE.FALLEN`, `THROWN`): the limp fall of a knockout (`fallOf`, cause `knockout`: never the `lie_down` clip), held on the floor; getting up, the fall played back;
 * - dead (a corpse of the ledger): the same fall from the moment it died, held on the floor while the corpse lasts.
 * These are the mannequin's own clips (owner, 2026-12-21: the undead clips come later, on their own front); a kind of body that lacks one draws the rest pose for it.
 *
 * The poses are sampled once per kind of body (a table of posed skeletons per clip, built off the frame a clip per macrotask), so a frame only picks each body's sample and writes its bones.
 * Bodies past `drawDistance`, or behind the view past `nearAll`, are taken out of the batches; the ones past `fullRate` metres write their bones one frame in `farEvery` (their place lags that
 * much). The kinds of body are `looks` (default a man and a woman of the mannequin's own colours): an agent's kind is a function of its height, so its corpse is the same body.
 */

/**
 * A kind of body of the horde: its sex, its stature (metres, default the sex's median) and build (girths only, default 1), the colours of its mannequin (`MannequinColors`: the skin tone of
 * an undead look, the hair's colour), its hair (default the sex's usual cut; `none` is bald) and the clothes painted on its skin (`MannequinClothes`). Each kind is one bake and its own
 * batches: a few draw calls per kind.
 */
export type HordeLook = {
  readonly sex: 'male' | 'female'
  readonly stature?: number
  readonly build?: number
  readonly colors?: Partial<MannequinColors>
  readonly hair?: HairStyle
  readonly clothes?: MannequinClothes
}

/** What the drawing reads of the crowd (`Crowd` of `game-crowd` is one). */
export type HordeCrowd = {
  readonly store: CrowdStore
  readonly corpses: { readonly entries: readonly { readonly id: number; readonly age: number; readonly sink: number; readonly data: Corpse }[] }
}

export type MannequinHordeOptions = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly crowd: HordeCrowd
  /** Solves the bake's fit and the fall's keys off the frame (`OffFrame.solve`); left out, on this thread between frames. */
  readonly solve?: CrowdSolve
  readonly looks?: readonly HordeLook[]
  /** The height of the ground under a body (the terrain); default the store's `y` (a corpse: 0). */
  readonly groundAt?: (x: number, z: number) => number
  /** Metres past which a body is not drawn (default 90). */
  readonly drawDistance?: number
  /** Metres within which a body behind the view is still drawn (its shadow, a turn of the head; default 6). */
  readonly nearAll?: number
  /** Metres within which every body writes its bones every frame (default 25), and how many frames apart the farther ones do (default 3). */
  readonly fullRate?: number
  readonly farEvery?: number
  /** The rows of a batch at most (the renderer's `capabilities.maxTextureSize`; default 2048). */
  readonly maxRows?: number
  /** The bodies drawn at the full level of detail at most, the nearest moving ones (default `FULL_LEVEL_BUDGET` of the mannequin crowd); the corpses are drawn a level lower. */
  readonly fullBudget?: number
  /** The living people among the horde (`createCivilians` of game-crowd: `Civilians.list`), drawn walking or running by their speed; the dead, the turned and the gone are not. */
  readonly civilians?: () => readonly HordeCivilian[]
  /** The kinds of body of the living (default `PLAIN_HORDE_LOOKS`); a civilian's kind is its `k` over them. */
  readonly civilianLooks?: readonly HordeLook[]
}

/** What the drawing reads of a civilian (`Civilian` of game-crowd is one). */
export type HordeCivilian = { readonly k: number; readonly x: number; readonly z: number; readonly yaw: number; readonly vx: number; readonly vz: number; readonly state: string }

/** The states of a civilian that are not drawn as one (a corpse is the ledger's, a turned one an agent). */
const NOT_A_PERSON: ReadonlySet<string> = new Set(['dead', 'undead', 'gone'])

/** Where the frame is seen from and whom the horde attacks. `viewYaw`: forward is `(-sin, -cos)`. */
export type HordeFrame = { readonly camera: { readonly x: number; readonly z: number }; readonly viewYaw: number; readonly target?: { readonly x: number; readonly z: number; readonly alive: boolean } | null }

export type MannequinHorde = {
  /** Bakes every kind of body and samples its clips off the frame; resolves when the horde can be drawn (the fall when its keys are back too). */
  warm(): Promise<void>
  /** One frame of the drawing. */
  update(dt: number, frame: HordeFrame): void
  /** Bodies drawn in the last frame (agents and corpses). */
  readonly drawn: number
  readonly drawCalls: number
  /** Triangles of the bodies drawn in the last frame (each at its level of detail), and bytes of bones the last frame sent to the GPU. */
  readonly triangles: number
  readonly uploadedBytes: number
  /** False once a batch drew on a renderer without WebGL2. */
  readonly supported: boolean
  /** Per kind: whether it is ready to draw and the clips it samples. */
  readonly kinds: readonly { readonly ready: boolean; readonly fall: boolean; readonly clips: readonly string[] }[]
  /** What agent `i` plays now ('none' when it is not drawn). */
  clipOf(i: number): string
  dispose(): void
}

/** The mannequin's own colours, a man and a woman: the plain horde. */
export const PLAIN_HORDE_LOOKS: readonly HordeLook[] = [{ sex: 'male' }, { sex: 'female' }]

/** The clips of a kind: the gaits, the strikes the attack loops and the fall (a ground clip: its keys asked off the frame). */
export const HORDE_CLIPS = { walk: 'walk', run: 'run', strikes: ['punch_right', 'jab'], fall: { cause: 'knockout', direction: [0, -1] } } as const

/** Samples per second of a clip's table, and the samples of a gait cycle. */
const SAMPLES_PER_SECOND = 30
const CYCLE_SAMPLES = 32
/** The agent moves above this speed (m/s), and runs above the geometric mean of its kind's walk and run speeds. */
const MOVING = 0.15
const MIN_RATE = 0.4
const MAX_RATE = 2
/** The attack pose by the target's distance, squared, with hysteresis (`game-crowd-three`'s `attackEnter`, `attackLeave`). */
const ATTACK_ENTER = 2.56
const ATTACK_LEAVE = 4.84

const NO_CLIP = 0
const CLIP_NAMES = ['none', 'idle', 'walk', 'run', 'strike', 'fall', 'rise', 'dead'] as const
type ClipCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** A clip sampled for one body: its posed skeletons from 0 to `duration` (a cycle: the last sample is the first's neighbour). */
type Table = { readonly frames: readonly skinning.BonePose[]; readonly duration: number; readonly cyclic: boolean }

type Kind = {
  readonly look: HordeLook
  readonly skeleton: pure.Skeleton
  readonly crowdLook: CrowdLook
  idle: Table | null
  walk: Table | null
  run: Table | null
  strikes: Table[]
  fall: Table | null
  walkSpeed: number
  runSpeed: number
  ready: boolean
}

type Placed = { x: number; y: number; z: number; yaw: number }

const poseOf = (posed: pure.PosedSkeleton): skinning.BonePose => ({ position: Float64Array.from(posed.position), orientation: Float64Array.from(posed.orientation) })

/** A clip of the catalogue sampled for `skeleton`: `samples` evenly over its duration (a ground clip placed on the floor by its frame). */
export const sampleClip = (skeleton: pure.Skeleton, animation: pure.BodyAnimation | pure.ground.GroundAnimation, samples: number, cyclic: boolean): Table => {
  const compiled = pure.compileSequence(skeleton, animation)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const isGround = pure.ground.isGroundAnimation(animation)
  const volume = isGround ? pure.ground.groundOf(skeleton).volume : null
  const frames: skinning.BonePose[] = []
  const last = cyclic ? samples : samples - 1
  for (let k = 0; k < samples; k++) {
    const t = Math.min(animation.duration - 1e-6, (k / Math.max(1, last)) * animation.duration)
    pure.samplePose(compiled, t, pose)
    if (isGround && volume) {
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(volume, animation, t, posed)
    } else pure.poseSkeleton(skeleton, pose, posed, pure.standOf(compiled.sequence))
    frames.push(poseOf(posed))
  }
  return { frames, duration: animation.duration, cyclic }
}

/** The sample of `table` at `t` seconds (a cycle wraps, a clip once holds its last). */
const frameAt = (table: Table, t: number): skinning.BonePose => {
  const n = table.frames.length
  if (table.cyclic) {
    const u = (((t / table.duration) % 1) + 1) % 1
    return table.frames[Math.floor(u * n) % n]!
  }
  const u = Math.min(1, Math.max(0, t / table.duration))
  return table.frames[Math.min(n - 1, Math.round(u * (n - 1)))]!
}

/** The kind of body of an agent or its corpse: a function of its height (spawned once, kept by the corpse). */
export const hordeKindOf = (height: number, kinds: number): number => (kinds <= 1 ? 0 : Math.floor(Math.abs(height) * 9973) % kinds)

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** The horde drawn as mannequins (see the file's note). */
export const createMannequinHorde = (options: MannequinHordeOptions): MannequinHorde => {
  const { THREE, scene, crowd } = options
  const looks = options.looks && options.looks.length > 0 ? options.looks : PLAIN_HORDE_LOOKS
  const drawDistance = options.drawDistance ?? 90
  const nearAll = options.nearAll ?? 6
  const fullRate = options.fullRate ?? 25
  const farEvery = Math.max(1, Math.round(options.farEvery ?? 3))
  const solve = options.solve
  const gpu: MannequinCrowd = createMannequinCrowd(THREE, () => scene, { ...(solve ? { solve } : {}), ...(options.maxRows !== undefined ? { maxRows: options.maxRows } : {}), ...(options.fullBudget !== undefined ? { fullBudget: options.fullBudget } : {}) })
  let alive = true
  const skeletons = new Map<string, pure.Skeleton>()
  const kindOf = (look: HordeLook): Kind => {
    const body = `${look.sex}|${look.stature ?? ''}|${look.build ?? ''}`
    let skeleton = skeletons.get(body)
    if (!skeleton) skeletons.set(body, (skeleton = playerSkeletonOf({ sex: look.sex, ...(look.stature === undefined ? {} : { stature: look.stature }), ...(look.build === undefined ? {} : { build: look.build }) })))
    const animationOf = animationsFor(skeleton)
    const extra = HORDE_CLIPS.strikes.flatMap((id) => {
      const animation = animationOf(id)
      return animation ? [pure.compileSequence(skeleton, animation)] : []
    })
    const crowdLook: CrowdLook = { hair: look.hair ?? defaultHairOf({ sex: look.sex, age: 30 }), ...(look.colors ? { colors: look.colors } : {}), ...(look.clothes ? { clothes: look.clothes } : {}), extra }
    return { look, skeleton, crowdLook, idle: null, walk: null, run: null, strikes: [], fall: null, walkSpeed: 1, runSpeed: 2.4, ready: false }
  }
  const kinds: Kind[] = looks.map(kindOf)
  const civilianKinds: Kind[] = options.civilians ? (options.civilianLooks && options.civilianLooks.length > 0 ? options.civilianLooks : PLAIN_HORDE_LOOKS).map(kindOf) : []
  const civilianBodies = new Map<HordeCivilian, { readonly body: CrowdBody; t: number; seen: number }>()

  // per agent (by its index in the store): its body, its kind, its clip and that clip's clock
  const capacity = crowd.store.capacity
  const bodies: (CrowdBody | null)[] = new Array<CrowdBody | null>(capacity).fill(null)
  const bodyKind = new Int16Array(capacity).fill(-1)
  const clip = new Uint8Array(capacity)
  const clipT = new Float32Array(capacity)
  const attackOn = new Uint8Array(capacity)
  let lastN = 0
  const corpseBodies = new Map<number, { readonly body: CrowdBody; readonly kind: number; seen: number }>()
  const place: Placed = { x: 0, y: 0, z: 0, yaw: 0 }
  let frameNo = 0
  let drawn = 0

  /** Samples the clips of a kind once it is baked, a clip per macrotask; the fall once its keys are back. */
  const sampleKind = async (kind: Kind): Promise<void> => {
    const animationOf = animationsFor(kind.skeleton)
    const rest = pure.createPosedSkeleton(kind.skeleton)
    pure.poseSkeleton(kind.skeleton, pure.createPose(kind.skeleton), rest)
    kind.idle = { frames: [poseOf(rest)], duration: 1, cyclic: true }
    const gait = (id: string): Table | null => {
      const animation = animationOf(id)
      return animation ? sampleClip(kind.skeleton, animation, CYCLE_SAMPLES, true) : null
    }
    await later()
    if (!alive) return
    kind.walk = gait(HORDE_CLIPS.walk)
    const walkAnimation = animationOf(HORDE_CLIPS.walk)
    if (walkAnimation) kind.walkSpeed = naturalSpeedOf(kind.skeleton, pure.compileSequence(kind.skeleton, walkAnimation))
    await later()
    if (!alive) return
    kind.run = gait(HORDE_CLIPS.run)
    const runAnimation = animationOf(HORDE_CLIPS.run)
    if (runAnimation) kind.runSpeed = naturalSpeedOf(kind.skeleton, pure.compileSequence(kind.skeleton, runAnimation))
    for (const id of HORDE_CLIPS.strikes) {
      await later()
      if (!alive) return
      const animation = animationOf(id)
      if (animation) kind.strikes.push(sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false))
    }
    kind.ready = true
  }

  /** Asks the fall's keys off the frame and samples it at the measured pace of a knockout once they are back. */
  const fallOfKind = (kind: Kind): Promise<void> => {
    const clips = pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: HORDE_CLIPS.fall.direction })
    if (!clips) return Promise.resolve()
    const animationOf = animationsFor(kind.skeleton)
    return new Promise<void>((resolve) => {
      const sample = (): void => {
        const animation = animationOf(clips.down)
        if (alive && animation && pure.ground.groundKeysReady(kind.skeleton, clips.down)) {
          const table = sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false)
          // the clip's own time over its measured pace: the table's seconds are the fall's
          const rate = pure.fallRateOf(kind.skeleton, clips.down)
          kind.fall = { ...table, duration: table.duration / Math.max(1e-6, rate) }
        }
        resolve()
      }
      askGroundKeys(kind.skeleton, clips.down, animationOf, solve ?? solveHere, () => alive, sample)
    })
  }

  let warming: Promise<void> | null = null
  const warm = (): Promise<void> =>
    (warming ??= Promise.all([
      ...kinds.map((kind) => Promise.all([gpu.warm(kind.skeleton, kind.crowdLook).then(() => sampleKind(kind)), fallOfKind(kind)])),
      ...civilianKinds.map((kind) => gpu.warm(kind.skeleton, kind.crowdLook).then(() => sampleKind(kind))),
    ]).then(() => undefined))

  const groundAt = options.groundAt

  const release = (i: number): void => {
    const body = bodies[i]
    if (body) gpu.remove(body)
    bodies[i] = null
    bodyKind[i] = -1
    clip[i] = NO_CLIP
  }

  /** What agent `i` plays this frame and the sample of it. */
  const agentPose = (kind: Kind, i: number, dt: number, target: HordeFrame['target']): skinning.BonePose => {
    const store = crowd.store
    const balance = store.balance[i]!
    const was = clip[i]! as ClipCode
    let next: ClipCode
    if (balance === BALANCE.FALLEN || balance === BALANCE.THROWN) next = kind.fall ? 5 : 1
    else if (balance === BALANCE.GETTING_UP) next = kind.fall ? 6 : 1
    else {
      const state = store.state[i]!
      let attacking = state === STATE.GRAB || state === STATE.SWING
      if (!attacking && state === STATE.CHASE && target?.alive) {
        const dx = store.x[i]! - target.x
        const dz = store.z[i]! - target.z
        attacking = dx * dx + dz * dz < (attackOn[i] ? ATTACK_LEAVE : ATTACK_ENTER)
      }
      attackOn[i] = attacking ? 1 : 0
      const speed = store.renderSpeed[i]!
      next = attacking && kind.strikes.length > 0 ? 4 : speed < MOVING ? 1 : speed > Math.sqrt(kind.walkSpeed * kind.runSpeed) && kind.run ? 3 : kind.walk ? 2 : 1
    }
    if (next !== was) {
      // a gait goes on from where the other was (walk and run share the phase); a strike and a fall start at their beginning; the rise starts where the fall is
      if (next === 6) clipT[i] = was === 5 ? Math.min(clipT[i]!, kind.fall!.duration) : kind.fall!.duration
      else if (!((next === 2 || next === 3) && (was === 2 || was === 3))) clipT[i] = 0
      clip[i] = next
    }
    const speed = store.renderSpeed[i]!
    switch (next) {
      case 2:
      case 3: {
        const table = next === 3 ? kind.run! : kind.walk!
        const natural = next === 3 ? kind.runSpeed : kind.walkSpeed
        // the shared phase of the gait advances by the clip's rate: the feet go back under the body at its speed
        clipT[i] = (clipT[i]! + (dt * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / natural))) / table.duration) % 1
        return frameAt(table, clipT[i]! * table.duration)
      }
      case 4: {
        const table = kind.strikes[i % kind.strikes.length]!
        clipT[i] = (clipT[i]! + dt) % table.duration
        return frameAt(table, clipT[i]!)
      }
      case 5:
        clipT[i] = clipT[i]! + dt
        return frameAt(kind.fall!, clipT[i]!)
      case 6:
        clipT[i] = Math.max(0, clipT[i]! - dt)
        return frameAt(kind.fall!, clipT[i]!)
      default:
        return kind.idle!.frames[0]!
    }
  }

  return {
    warm,
    update(dt, frame) {
      if (!warming) void warm()
      frameNo++
      drawn = 0
      const store = crowd.store
      const cx = frame.camera.x
      const cz = frame.camera.z
      const fx = -Math.sin(frame.viewYaw)
      const fz = -Math.cos(frame.viewYaw)
      const far2 = drawDistance * drawDistance
      const near2 = nearAll * nearAll
      const full2 = fullRate * fullRate
      const seen = (x: number, z: number): number => {
        const dx = x - cx
        const dz = z - cz
        const d2 = dx * dx + dz * dz
        if (d2 > far2) return -1
        if (d2 > near2 && dx * fx + dz * fz < 0) return -1
        return d2
      }
      for (let i = store.n; i < lastN; i++) release(i)
      lastN = store.n
      for (let i = 0; i < store.n; i++) {
        const d2 = seen(store.x[i]!, store.z[i]!)
        const k = hordeKindOf(store.height[i]!, kinds.length)
        const kind = kinds[k]!
        if (d2 < 0 || !kind.ready) {
          if (bodies[i]) release(i)
          continue
        }
        if (bodies[i] && bodyKind[i] !== k) release(i)
        let fresh = false
        if (!bodies[i]) {
          const body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!body) continue
          bodies[i] = body
          bodyKind[i] = k
          fresh = true
        }
        const pose = agentPose(kind, i, dt, frame.target)
        drawn++
        if (!fresh && d2 > full2 && (frameNo + i) % farEvery !== 0) continue
        place.x = store.x[i]!
        place.z = store.z[i]!
        place.y = groundAt ? groundAt(place.x, place.z) : store.y[i]!
        place.yaw = store.renderYaw[i]!
        gpu.set(bodies[i]!, pose, place)
      }
      // the dead: the knockout's fall from the moment they died, held on the floor
      for (const entry of crowd.corpses.entries) {
        const { data } = entry
        const k = hordeKindOf(data.height, kinds.length)
        const kind = kinds[k]!
        const had = corpseBodies.get(entry.id)
        if (seen(data.x, data.z) < 0 || !kind.ready || !kind.fall) {
          if (had) {
            gpu.remove(had.body)
            corpseBodies.delete(entry.id)
          }
          continue
        }
        let body = had?.body ?? null
        if (!had) {
          body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!body) continue
          // a corpse falls once and holds on the floor: a level of detail lower than a body on its feet
          gpu.setStill(body, true)
          corpseBodies.set(entry.id, { body, kind: k, seen: frameNo })
        } else had.seen = frameNo
        drawn++
        // past the fall the pose holds: its bones are written again only when it is new or still falling
        if (had && entry.sink === 0 && entry.age > kind.fall.duration + 0.1) continue
        place.x = data.x
        place.z = data.z
        place.y = (groundAt ? groundAt(data.x, data.z) : 0) - entry.sink * CORPSE_SINK_DEPTH
        place.yaw = data.yaw
        gpu.set(body!, frameAt(kind.fall, entry.age), place)
      }
      // the living among the horde: the walk or the run by their speed
      for (const civilian of options.civilians?.() ?? []) {
        const kind = civilianKinds[Math.abs(civilian.k) % civilianKinds.length]!
        const had = civilianBodies.get(civilian)
        if (NOT_A_PERSON.has(civilian.state) || seen(civilian.x, civilian.z) < 0 || !kind.ready) {
          if (had) {
            gpu.remove(had.body)
            civilianBodies.delete(civilian)
          }
          continue
        }
        let held = had
        if (!held) {
          const body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!body) continue
          civilianBodies.set(civilian, (held = { body, t: 0, seen: frameNo }))
        } else held.seen = frameNo
        const speed = Math.hypot(civilian.vx, civilian.vz)
        const running = speed > Math.sqrt(kind.walkSpeed * kind.runSpeed) && kind.run !== null
        const table = speed < MOVING ? null : running ? kind.run : kind.walk
        let pose = kind.idle!.frames[0]!
        if (table) {
          held.t = (held.t + (dt * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / (running ? kind.runSpeed : kind.walkSpeed)))) / table.duration) % 1
          pose = frameAt(table, held.t * table.duration)
        }
        drawn++
        place.x = civilian.x
        place.z = civilian.z
        place.y = groundAt ? groundAt(civilian.x, civilian.z) : 0
        place.yaw = civilian.yaw
        gpu.set(held.body, pose, place)
      }
      for (const [civilian, held] of civilianBodies)
        if (held.seen !== frameNo) {
          gpu.remove(held.body)
          civilianBodies.delete(civilian)
        }
      for (const [id, held] of corpseBodies)
        if (held.seen !== frameNo) {
          gpu.remove(held.body)
          corpseBodies.delete(id)
        }
      gpu.commit(frame.camera)
    },
    get drawn() {
      return drawn
    },
    get drawCalls() {
      return gpu.drawCalls
    },
    get triangles() {
      return gpu.triangles
    },
    get uploadedBytes() {
      return gpu.uploadedBytes
    },
    get supported() {
      return gpu.supported
    },
    get kinds() {
      return kinds.map((kind) => ({ ready: kind.ready, fall: kind.fall !== null, clips: [...(kind.walk ? [HORDE_CLIPS.walk] : []), ...(kind.run ? [HORDE_CLIPS.run] : []), ...HORDE_CLIPS.strikes.slice(0, kind.strikes.length)] }))
    },
    clipOf(i) {
      return bodies[i] ? CLIP_NAMES[clip[i]!]! : 'none'
    },
    dispose() {
      alive = false
      gpu.dispose()
      bodies.fill(null)
      corpseBodies.clear()
      civilianBodies.clear()
    },
  }
}
