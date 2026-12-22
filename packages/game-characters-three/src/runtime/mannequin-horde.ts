import { CORPSE_SINK_DEPTH, skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { BALANCE, BALANCE_DEFAULTS, STATE, mix32, unit } from '@adatechnology/game-crowd'
import type { Corpse, CrowdStore } from '@adatechnology/game-crowd'

import { defaultHairOf } from '../mannequin'
import type { HairStyle, MannequinColors } from '../mannequin'
import { createMannequinCrowd } from '../mannequin-gpu'
import type { CrowdBody, CrowdLook, CrowdSolve, MannequinClothes, MannequinCrowd } from '../mannequin-gpu'
import { CROSS_FADE, naturalSpeedOf } from '../test-area/mannequin-avatar'
import type { THREE_NS, Three } from '../three'
import { animationsFor, askGroundKeys, playerSkeletonOf, solveHere } from './player-mannequin'

/**
 * The horde of `game-crowd` drawn as mannequins on the GPU (owner, 2026-12-21: "o boneco novo é o único corpo"; spec of the hordes, 2026-12-20). This file only draws: the crowd decides where
 * each agent goes, whom it chases and when it attacks; each agent is a body of the mannequin crowd (`createMannequinCrowd`: one bake per kind of body, off the frame, every body of a kind in one
 * draw call per surface) posed by what the store says it does:
 * - on its feet, by its speed (`renderSpeed`): the rest, the walk or the run of the body's catalogue, at the rate that keeps its feet on the floor (`naturalSpeedOf`), the walk and the run apart
 *   by a band of `GAIT_BAND` m/s around the mean of their speeds; each agent with its own phase and its own cadence (`RATE_SPREAD` around the rate), from its identity: no two step together;
 * - chasing with the target within reach of its fist (`strikeEnterOf`: the reach the strike clip measures and a step), or grabbing: a strike of the catalogue (the cross or the jab, by identity) looped;
 * - knocked down (`BALANCE.FALLEN`, `THROWN`): the limp fall of a knockout (`fallClipsOf`, cause `knockout`: never the `lie_down` clip) to the side its motion throws it, held on the floor;
 *   getting up, the knockout's own get-up clip of that side (`up`), played over the crowd's `getUpSeconds`;
 * - dead (a corpse of the ledger): the fall of the side its motion threw it, from the pose it had when it died, at a pace of its own, held on the floor while the corpse lasts.
 * Every change of clip is a cross-fade of `CROSS_FADE` s (the player's avatar's) from the pose the body showed, the death included.
 * These are the mannequin's own clips (owner, 2026-12-21: the undead clips come later, on their own front); a kind of body that lacks one draws the rest pose for it.
 *
 * The poses are sampled once per kind of body (a table of posed skeletons per clip, built off the frame a clip per macrotask), so a frame only picks each body's sample and writes its bones.
 * Bodies past `drawDistance`, or behind the view past `nearAll`, are taken out of the batches; the ones past `fullRate` metres write their bones one frame in `farEvery` and only move them to
 * their place on the others (`move`: the place never lags). The kinds of body are `looks` (default a man and a woman of the mannequin's own colours): an agent's kind is a function of its height, so its corpse is the same body.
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
  /** Seconds a body takes to get up (the crowd's `balance.getUpSeconds`: it lets the body go then; default the crowd's default): the get-up clip is played over them. */
  readonly getUpSeconds?: number
  /** The living people among the horde (`createCivilians` of game-crowd: `Civilians.list`), drawn walking or running by their speed; the dead, the turned and the gone are not. */
  readonly civilians?: () => readonly HordeCivilian[]
  /** The kinds of body of the living (default `PLAIN_HORDE_LOOKS`); a civilian's kind is its `k` over them. */
  readonly civilianLooks?: readonly HordeLook[]
}

/** What the drawing reads of a civilian (`Civilian` of game-crowd is one): `id` is stable for its life (its phase and cadence are drawn from it). */
export type HordeCivilian = { readonly id: string; readonly k: number; readonly x: number; readonly z: number; readonly yaw: number; readonly vx: number; readonly vz: number; readonly state: string }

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
  readonly kinds: readonly { readonly ready: boolean; readonly fall: boolean; readonly clips: readonly string[]; readonly rises: readonly string[] }[]
  /** What agent `i` plays now ('none' when it is not drawn). */
  clipOf(i: number): string
  /** The pose agent `i` showed in the last frame its bones were written (null when it is not drawn). */
  poseOf(i: number): skinning.BonePose | null
  /** The pose a living civilian was last written with (null when it is not drawn). */
  civilianPoseOf(civilian: HordeCivilian): skinning.BonePose | null
  /** The pose corpse `id` of the ledger was last written with (null when it is not drawn). */
  corpsePoseOf(id: number): skinning.BonePose | null
  /** Where corpse `id` was last drawn (its place in the ledger and the slide of the motion it died with), or null. */
  corpsePlaceOf(id: number): { readonly x: number; readonly z: number } | null
  dispose(): void
}

/** The mannequin's own colours, a man and a woman: the plain horde. */
export const PLAIN_HORDE_LOOKS: readonly HordeLook[] = [{ sex: 'male' }, { sex: 'female' }]

/** The clips of a kind: the gaits, the strikes the attack loops and the fall (ground clips: their keys asked off the frame; a knockout's, a down and an up for each side). */
export const HORDE_CLIPS = { walk: 'walk', run: 'run', strikes: ['punch_right', 'jab'], fall: { cause: 'knockout' } } as const
/** The sides a knockout throws a body to, in the order of the kind's tables (`KNOCKOUT_CLIPS`). */
const SIDES = ['back', 'left', 'right'] as const
const SIDE_DIRECTION: Readonly<Record<(typeof SIDES)[number], readonly [number, number]>> = { back: [0, -1], left: [1, 0], right: [-1, 0] }

/** Samples per second of a clip's table, and the samples of a gait cycle. */
const SAMPLES_PER_SECOND = 30
const CYCLE_SAMPLES = 32
/** The agent moves above this speed (m/s), and runs above the geometric mean of its kind's walk and run speeds. */
const MOVING = 0.15
const MIN_RATE = 0.4
const MAX_RATE = 2
/** Design values, no source: the band between the walk and the run (m/s, half on each side of the mean of their speeds), the spread of an agent's cadence around its rate (±), the step a
 * strike takes past the fist's reach (m) and how much farther the target goes before the strike ends (m). */
export const GAIT_BAND = 0.3
export const RATE_SPREAD = 0.08
export const STRIKE_STEP = 0.3
const STRIKE_LEAVE = 0.5
/** Design value, no source: a corpse's fall plays at its own pace, this much faster or slower (±) by its identity. */
const CORPSE_PACE_SPREAD = 0.15
/** Metres within which a corpse new this frame is the agent that left its row this frame (the same body: its pose, its motion). */
const CORPSE_MATCH = 1
/**
 * Design values, no source: a fall begins where the pelvis has sunk under `OFF_BALANCE` of its standing height (the knees have given: the first 0.24 s of a knockout clip are a body still
 * upright, which a body that dies running is not), the trunk lands when the pelvis is under `LANDED` of it, and a body that lands moving slides on the ground with `SLIDE_FRICTION` (a
 * clothed body on a street) until it stops.
 */
const OFF_BALANCE = 0.9
const LANDED = 0.4
const SLIDE_FRICTION = 0.6
const GRAVITY = 9.81

/** The seconds of a fall table at which the body is off balance and at which its trunk lands (`OFF_BALANCE`, `LANDED`), read from its pelvis. */
const fallMarksOf = (skeleton: pure.Skeleton, table: Table): { readonly start: number; readonly landed: number } => {
  const pelvis = skeleton.index.get('pelvis')!
  const n = table.frames.length
  const standing = table.frames[0]!.position[pelvis * 3 + 1]!
  const at = (k: number): number => (k / Math.max(1, n - 1)) * table.duration
  let start = -1
  let landed = table.duration
  for (let k = 0; k < n; k++) {
    const y = table.frames[k]!.position[pelvis * 3 + 1]!
    if (start < 0 && y < standing * OFF_BALANCE) start = at(k)
    if (y < standing * LANDED) {
      landed = at(k)
      break
    }
  }
  return { start: Math.max(0, start), landed }
}

/**
 * How far a body that died moving at `speed` m/s has gone `age` seconds later: at its speed until its trunk lands (`landing` s), then sliding to a stop under `SLIDE_FRICTION`; and whether it
 * still moves.
 */
export const deathSlideOf = (speed: number, landing: number, age: number): { readonly distance: number; readonly moving: boolean } => {
  const flight = Math.min(age, landing)
  const brake = SLIDE_FRICTION * GRAVITY
  const stop = speed / brake
  const sliding = Math.min(Math.max(0, age - landing), stop)
  return { distance: speed * flight + speed * sliding - 0.5 * brake * sliding * sliding, moving: age < landing + stop }
}
/** Below this speed (m/s) the motion of a body does not say where it falls: its identity does. */
const FALL_MOTION = 0.5
/** The salts of the draws by identity (the drawing's own: `unit` of game-crowd, never the crowd's stream). */
const SALT = { PHASE: 0x9a5e1, RATE: 0x7a7e2, STRIKE: 0x5b1c3, SIDE: 0x51de4, PACE: 0xc0a5e } as const
/** The agents that leave their row in a frame remembered (a death, a removal: the last agent takes the row). */
const LEAVERS = 128

const NO_CLIP = 0
const CLIP_NAMES = ['none', 'idle', 'walk', 'run', 'strike', 'fall', 'rise', 'dead'] as const
const FADE_DONE = 1e9
type ClipCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** A clip sampled for one body: its posed skeletons from 0 to `duration` (a cycle: the last sample is the first's neighbour). */
type Table = {
  readonly frames: readonly skinning.BonePose[]
  readonly duration: number
  readonly cyclic: boolean
  /** A fall's: the second the body is off balance (it starts there: a body that dies or is knocked down while moving is already going) and the second its trunk lands. */
  readonly start?: number
  readonly landed?: number
}

type Kind = {
  readonly look: HordeLook
  readonly skeleton: pure.Skeleton
  readonly crowdLook: CrowdLook
  idle: Table | null
  walk: Table | null
  run: Table | null
  strikes: Table[]
  /** A knockout's fall and get-up per side (`SIDES`); `fall` the back one, there once any is. */
  readonly falls: (Table | null)[]
  readonly rises: (Table | null)[]
  fall: Table | null
  /** The target's distance (squared) the strike begins and ends at. */
  strikeEnter2: number
  strikeLeave2: number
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

/** The reach of a strike clip (m): the farthest a wrist goes from the body's place on the floor plane over the clip. */
export const strikeReachOf = (skeleton: pure.Skeleton, table: Table): number => {
  const wrists = [skeleton.index.get('wristR')!, skeleton.index.get('wristL')!]
  let reach = 0
  for (const frame of table.frames) for (const w of wrists) reach = Math.max(reach, Math.hypot(frame.position[w * 3]!, frame.position[w * 3 + 2]!))
  return reach
}
/** The target's distance (m) a strike begins at: its fist's reach and a step (`STRIKE_STEP`). */
export const strikeEnterOf = (reach: number): number => reach + STRIKE_STEP

/** The side (`SIDES`) a body moving at `(wx, wz)` in the world, turned `yaw`, falls to (`knockoutSideOf`): its identity's when it barely moves or goes forward (no forward knockout). */
export const fallSideOf = (wx: number, wz: number, yaw: number, identity: number): number => {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  // the world motion in the body's frame (the inverse of the place's turn: x = c x' - s z', z = s x' + c z'); +z its front, +x its left
  const bx = c * wx - s * wz
  const bz = s * wx + c * wz
  const drawn = unit(identity, 0, SALT.SIDE)
  if (Math.hypot(bx, bz) < FALL_MOTION) return Math.min(2, Math.floor(drawn * 3))
  if (bz > 0 && bz >= Math.abs(bx)) return drawn < 0.5 ? 1 : 2
  return SIDES.indexOf(pure.knockoutSideOf([bx, bz]))
}

/** `out` the mix of `a` and `b` by `w` (0: a, 1: b): positions lerped, orientations nlerped on the near hemisphere. */
const blendPose = (a: skinning.BonePose, b: skinning.BonePose, w: number, out: skinning.BonePose): void => {
  const ap = a.position
  const bp = b.position
  const op = out.position
  for (let k = 0; k < op.length; k++) op[k] = ap[k]! + (bp[k]! - ap[k]!) * w
  const aq = a.orientation
  const bq = b.orientation
  const oq = out.orientation
  for (let k = 0; k < oq.length; k += 4) {
    const sign = aq[k]! * bq[k]! + aq[k + 1]! * bq[k + 1]! + aq[k + 2]! * bq[k + 2]! + aq[k + 3]! * bq[k + 3]! < 0 ? -1 : 1
    let len = 0
    for (let c = 0; c < 4; c++) {
      const v = aq[k + c]! + (sign * bq[k + c]! - aq[k + c]!) * w
      oq[k + c] = v
      len += v * v
    }
    len = 1 / Math.sqrt(len)
    for (let c = 0; c < 4; c++) oq[k + c]! *= len
  }
}

const copyPose = (from: skinning.BonePose, to: skinning.BonePose): void => {
  to.position.set(from.position)
  to.orientation.set(from.orientation)
}

const poseFor = (skeleton: pure.Skeleton): skinning.BonePose => ({ position: new Float64Array(skeleton.count * 3), orientation: new Float64Array(skeleton.count * 4) })
/** `pose` if it has room for `skeleton`'s bones, else a new one (made once per row, never per frame). */
const fitted = (pose: skinning.BonePose | null, skeleton: pure.Skeleton): skinning.BonePose => (pose && pose.position.length === skeleton.count * 3 ? pose : poseFor(skeleton))

/** A stable 32-bit identity of a name (FNV-1a, then the crowd's `mix32`): a civilian's, made once when it is first drawn. */
const identityOfName = (name: string): number => {
  let hash = 0x811c9dc5
  for (let k = 0; k < name.length; k++) hash = Math.imul(hash ^ name.charCodeAt(k), 0x01000193)
  return mix32(hash >>> 0)
}

/** The strike of the kind an agent throws (the cross or the jab), by its identity. */
const strikeOf = (identity: number, kind: Kind): number => Math.floor(unit(identity, 0, SALT.STRIKE) * kind.strikes.length) % kind.strikes.length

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
  const getUpSeconds = options.getUpSeconds ?? BALANCE_DEFAULTS.getUpSeconds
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
    // the strike's reach is measured once its clips are sampled (`sampleKind`), before the kind is ready
    return { look, skeleton, crowdLook, idle: null, walk: null, run: null, strikes: [], falls: [null, null, null], rises: [null, null, null], fall: null, strikeEnter2: 0, strikeLeave2: 0, walkSpeed: 1, runSpeed: 2.4, ready: false }
  }
  const kinds: Kind[] = looks.map(kindOf)
  const civilianKinds: Kind[] = options.civilians ? (options.civilianLooks && options.civilianLooks.length > 0 ? options.civilianLooks : PLAIN_HORDE_LOOKS).map(kindOf) : []
  const civilianBodies = new Map<HordeCivilian, { readonly body: CrowdBody; t: number; seen: number; readonly cadence: number; running: boolean; pose: skinning.BonePose | null }>()

  // per agent (by its index in the store): its body, its kind, its clip and that clip's clock (a gait's: its phase, 0 to 1), whose it is (`identity`), its cadence, the side it falls to,
  // the seconds since its clip changed, the pose it showed then (`from`) and the mix it shows during the fade (`mixed`), and what it showed last (`shown`: a sample or its `mixed`)
  const capacity = crowd.store.capacity
  const bodies: (CrowdBody | null)[] = new Array<CrowdBody | null>(capacity).fill(null)
  const bodyKind = new Int16Array(capacity).fill(-1)
  const clip = new Uint8Array(capacity)
  const clipT = new Float32Array(capacity)
  const attackOn = new Uint8Array(capacity)
  const runOn = new Uint8Array(capacity)
  const owner = new Uint32Array(capacity)
  const owned = new Uint8Array(capacity)
  const cadence = new Float32Array(capacity)
  const side = new Uint8Array(capacity)
  const fade = new Float32Array(capacity).fill(FADE_DONE)
  const from: (skinning.BonePose | null)[] = new Array<skinning.BonePose | null>(capacity).fill(null)
  const mixed: (skinning.BonePose | null)[] = new Array<skinning.BonePose | null>(capacity).fill(null)
  const shown: (skinning.BonePose | null)[] = new Array<skinning.BonePose | null>(capacity).fill(null)
  // the agents that left their row this frame: whose, where, how they moved, their clip, and the pose they showed
  const leaver = {
    count: 0,
    identity: new Uint32Array(LEAVERS),
    row: new Int32Array(LEAVERS),
    x: new Float32Array(LEAVERS),
    z: new Float32Array(LEAVERS),
    vx: new Float32Array(LEAVERS),
    vz: new Float32Array(LEAVERS),
    yaw: new Float32Array(LEAVERS),
    taken: new Uint8Array(LEAVERS),
    pose: new Array<skinning.BonePose | null>(LEAVERS).fill(null),
    clip: new Uint8Array(LEAVERS),
    clipT: new Float32Array(LEAVERS),
    attackOn: new Uint8Array(LEAVERS),
    runOn: new Uint8Array(LEAVERS),
    side: new Uint8Array(LEAVERS),
  }
  let lastN = 0
  type CorpseDrawn = {
    readonly body: CrowdBody
    readonly kind: number
    seen: number
    readonly side: number
    readonly pace: number
    readonly from: skinning.BonePose | null
    readonly mixed: skinning.BonePose | null
    last: skinning.BonePose | null
    /** Where it was last drawn (the ledger's place and the slide of its death's motion). */
    x: number
    z: number
  }
  const corpseBodies = new Map<number, CorpseDrawn>()
  // the poses of corpses gone, to the next (a death is an event, not a frame: still, nothing made per death once the pool holds enough)
  const spare: skinning.BonePose[] = []
  const takePose = (skeleton: pure.Skeleton): skinning.BonePose => {
    const pose = spare.pop()
    return fitted(pose ?? null, skeleton)
  }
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
    const enter = strikeEnterOf(Math.max(0, ...kind.strikes.map((table) => strikeReachOf(kind.skeleton, table))))
    kind.strikeEnter2 = enter * enter
    kind.strikeLeave2 = (enter + STRIKE_LEAVE) ** 2
    kind.ready = true
  }

  /**
   * Asks the keys of a knockout's clips off the frame (a down and an up for each side) and samples each once they are back: the fall at the measured pace of a knockout, the get-up over the
   * crowd's `getUpSeconds` (the crowd lets the body go then).
   */
  const fallOfKind = (kind: Kind): Promise<void> => {
    const animationOf = animationsFor(kind.skeleton)
    const ground = (id: string, seconds: (table: Table) => number): Promise<Table | null> =>
      new Promise((resolve) => {
        const sample = (): void => {
          const animation = animationOf(id)
          if (!alive || !animation || !pure.ground.groundKeysReady(kind.skeleton, id)) return resolve(null)
          const table = sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false)
          resolve({ ...table, duration: seconds(table) })
        }
        askGroundKeys(kind.skeleton, id, animationOf, solve ?? solveHere, () => alive, sample)
      })
    return Promise.all(
      SIDES.map(async (side, n) => {
        const clips = pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[side] })
        if (!clips) return
        // the clip's own time over its measured pace: the table's seconds are the fall's
        const down = await ground(clips.down, (table) => table.duration / Math.max(1e-6, pure.fallRateOf(kind.skeleton, clips.down)))
        kind.falls[n] = down ? { ...down, ...fallMarksOf(kind.skeleton, down) } : null
        kind.rises[n] = await ground(clips.up, () => getUpSeconds)
        if (n === 0) kind.fall = kind.falls[0]!
      }),
    ).then(() => {
      kind.fall ??= kind.falls.find((table) => table !== null) ?? null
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
    owned[i] = 0
    fade[i] = FADE_DONE
    shown[i] = null
  }

  // where each drawn agent was last frame and how it moved (its velocity and its push: the motion a death throws the body with)
  const atX = new Float32Array(capacity)
  const atZ = new Float32Array(capacity)
  const atVX = new Float32Array(capacity)
  const atVZ = new Float32Array(capacity)
  const atYaw = new Float32Array(capacity)

  /** The agent of row `i` left it (dead, removed, or moved to another row): what it was is kept for this frame. */
  const leave = (i: number): void => {
    owned[i] = 0
    const pose = shown[i]
    const k = bodyKind[i]!
    if (leaver.count >= LEAVERS || !pose || k < 0) return
    const l = leaver.count++
    leaver.identity[l] = owner[i]!
    leaver.row[l] = i
    leaver.x[l] = atX[i]!
    leaver.z[l] = atZ[i]!
    leaver.vx[l] = atVX[i]!
    leaver.vz[l] = atVZ[i]!
    leaver.yaw[l] = atYaw[i]!
    leaver.taken[l] = 0
    leaver.clip[l] = clip[i]!
    leaver.clipT[l] = clipT[i]!
    leaver.attackOn[l] = attackOn[i]!
    leaver.runOn[l] = runOn[i]!
    leaver.side[l] = side[i]!
    const kept = (leaver.pose[l] = fitted(leaver.pose[l]!, kinds[k]!.skeleton))
    copyPose(pose, kept)
  }

  /** Row `i` has a new agent: one that moved from another row goes on with its clip and fades from the pose it showed; a new one starts afresh. */
  const adopt = (i: number, kind: Kind): void => {
    const id = crowd.store.identity[i]!
    owner[i] = id
    owned[i] = 1
    cadence[i] = 1 + RATE_SPREAD * (2 * unit(id, 0, SALT.RATE) - 1)
    for (let l = 0; l < leaver.count; l++) {
      if (leaver.taken[l] || leaver.identity[l] !== id) continue
      leaver.taken[l] = 1
      clip[i] = leaver.clip[l]!
      clipT[i] = leaver.clipT[l]!
      attackOn[i] = leaver.attackOn[l]!
      runOn[i] = leaver.runOn[l]!
      side[i] = leaver.side[l]!
      const was = (from[i] = fitted(from[i]!, kind.skeleton))
      copyPose(leaver.pose[l]!, was)
      fade[i] = 0
      return
    }
    clip[i] = NO_CLIP
    attackOn[i] = 0
    runOn[i] = 0
    fade[i] = FADE_DONE
    shown[i] = null
  }

  /** The fall of `kind` to side `n` (the back one when that side's keys are not back). */
  const fallOf = (kind: Kind, n: number): Table => kind.falls[n] ?? kind.fall!

  /** What agent `i` plays this frame and the sample of it; a change of clip keeps the pose it showed to fade from. */
  const agentPose = (kind: Kind, i: number, dt: number, target: HordeFrame['target']): skinning.BonePose => {
    const store = crowd.store
    const id = owner[i]!
    const balance = store.balance[i]!
    const was = clip[i]! as ClipCode
    const speed = store.renderSpeed[i]!
    let next: ClipCode
    if (balance === BALANCE.FALLEN || balance === BALANCE.THROWN) next = kind.fall ? 5 : 1
    else if (balance === BALANCE.GETTING_UP) next = kind.fall ? 6 : 1
    else {
      const state = store.state[i]!
      let attacking = state === STATE.GRAB || state === STATE.SWING
      if (!attacking && state === STATE.CHASE && target?.alive) {
        const dx = store.x[i]! - target.x
        const dz = store.z[i]! - target.z
        attacking = dx * dx + dz * dz < (attackOn[i] ? kind.strikeLeave2 : kind.strikeEnter2)
      }
      attackOn[i] = attacking ? 1 : 0
      // the walk and the run apart by a band around the mean of their speeds: a body at the edge does not flip between them
      const mean = Math.sqrt(kind.walkSpeed * kind.runSpeed)
      const running = speed > mean + (runOn[i] ? -GAIT_BAND / 2 : GAIT_BAND / 2)
      runOn[i] = running ? 1 : 0
      next = attacking && kind.strikes.length > 0 ? 4 : speed < MOVING ? 1 : running && kind.run ? 3 : kind.walk ? 2 : 1
    }
    if (next !== was) {
      // the fade starts from the pose the body showed (none for a body new to the drawing)
      const before = shown[i]
      if (was !== NO_CLIP && before) {
        const kept = (from[i] = fitted(from[i]!, kind.skeleton))
        if (before !== kept) copyPose(before, kept)
        fade[i] = 0
      } else fade[i] = FADE_DONE
      const gait = next === 2 || next === 3
      // a gait goes on from where the other was (walk and run share the phase), else it starts at the agent's own phase; a strike at its own moment; a fall to the side its motion throws
      // it; the get-up from its start
      if (gait && !(was === 2 || was === 3)) clipT[i] = unit(id, 0, SALT.PHASE)
      else if (next === 4) clipT[i] = unit(id, 1, SALT.STRIKE) * kind.strikes[strikeOf(id, kind)]!.duration
      else if (next === 5) {
        side[i] = fallSideOf(store.vx[i]! + store.pushX[i]!, store.vz[i]! + store.pushZ[i]!, store.renderYaw[i]!, id)
        // a body knocked down is already off balance: the fall starts there (its motion is the crowd's: it slides on the push)
        clipT[i] = fallOf(kind, side[i]!).start ?? 0
      } else if (next === 6) clipT[i] = kind.rises[side[i]!] ? 0 : was === 5 ? Math.min(clipT[i]!, fallOf(kind, side[i]!).duration) : fallOf(kind, side[i]!).duration
      clip[i] = next
    }
    if (fade[i]! < FADE_DONE) fade[i]! += dt
    switch (next) {
      case 2:
      case 3: {
        const table = next === 3 ? kind.run! : kind.walk!
        const natural = next === 3 ? kind.runSpeed : kind.walkSpeed
        // the phase of the gait advances by the clip's rate (the feet go back under the body at its speed) times the agent's own cadence
        clipT[i] = (clipT[i]! + (dt * cadence[i]! * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / natural))) / table.duration) % 1
        return frameAt(table, clipT[i]! * table.duration)
      }
      case 4: {
        const table = kind.strikes[strikeOf(id, kind)]!
        clipT[i] = (clipT[i]! + dt) % table.duration
        return frameAt(table, clipT[i]!)
      }
      case 5:
        clipT[i] = clipT[i]! + dt
        return frameAt(fallOf(kind, side[i]!), clipT[i]!)
      case 6: {
        const rise = kind.rises[side[i]!]
        if (rise) {
          clipT[i] = Math.min(rise.duration, clipT[i]! + dt)
          return frameAt(rise, clipT[i]!)
        }
        // no get-up clip yet: the fall played back
        clipT[i] = Math.max(0, clipT[i]! - dt)
        return frameAt(fallOf(kind, side[i]!), clipT[i]!)
      }
      default:
        return kind.idle!.frames[0]!
    }
  }

  /** The pose agent `i` shows: the sample, or during a fade its mix with the pose it showed at the change (eased). */
  const shownPose = (kind: Kind, i: number, sample: skinning.BonePose): skinning.BonePose => {
    const was = from[i]
    if (fade[i]! >= CROSS_FADE || !was) return sample
    const u = fade[i]! / CROSS_FADE
    const out = (mixed[i] = fitted(mixed[i]!, kind.skeleton))
    blendPose(was, sample, u * u * (3 - 2 * u), out)
    return out
  }

  const forgetCorpse = (id: number, held: CorpseDrawn): void => {
    gpu.remove(held.body)
    if (held.from) spare.push(held.from)
    if (held.mixed) spare.push(held.mixed)
    corpseBodies.delete(id)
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
      // the agents that left their row since the last frame (the store moves its last agent into the row of one removed)
      leaver.count = 0
      const rows = Math.max(lastN, store.n)
      for (let i = 0; i < rows; i++) if (owned[i] && (i >= store.n || owner[i] !== store.identity[i])) leave(i)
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
        if (!owned[i]) adopt(i, kind)
        const sample = agentPose(kind, i, dt, frame.target)
        drawn++
        place.x = store.x[i]!
        place.z = store.z[i]!
        place.y = groundAt ? groundAt(place.x, place.z) : store.y[i]!
        place.yaw = store.renderYaw[i]!
        atX[i] = place.x
        atZ[i] = place.z
        atVX[i] = store.vx[i]! + store.pushX[i]!
        atVZ[i] = store.vz[i]! + store.pushZ[i]!
        atYaw[i] = place.yaw
        // a far body writes its bones one frame in `farEvery`; on the others they only go to its place
        if (!fresh && d2 > full2 && (frameNo + i) % farEvery !== 0) {
          gpu.move(bodies[i]!, place)
          continue
        }
        const pose = shownPose(kind, i, sample)
        shown[i] = pose
        gpu.set(bodies[i]!, pose, place)
      }
      // the dead: a knockout's fall from the moment they died (from the pose they showed, when the drawing saw them die), held on the floor
      for (const entry of crowd.corpses.entries) {
        const { data } = entry
        const k = hordeKindOf(data.height, kinds.length)
        const kind = kinds[k]!
        let held = corpseBodies.get(entry.id)
        const isNew = !held
        if (seen(data.x, data.z) < 0 || !kind.ready || !kind.fall) {
          if (held) forgetCorpse(entry.id, held)
          continue
        }
        if (!held) {
          const body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!body) continue
          // a corpse falls once and holds on the floor: a level of detail lower than a body on its feet
          gpu.setStill(body, true)
          // the agent that left its row this frame where the corpse lies: the same body, its motion and its pose; else its seed is its identity
          let found = -1
          let best = CORPSE_MATCH * CORPSE_MATCH
          for (let l = 0; l < leaver.count; l++) {
            if (leaver.taken[l]) continue
            const d = (leaver.x[l]! - data.x) ** 2 + (leaver.z[l]! - data.z) ** 2
            if (d <= best) {
              best = d
              found = l
            }
          }
          const id = found >= 0 ? leaver.identity[found]! : Math.floor(data.seed * 0x19999999) >>> 0
          let was: skinning.BonePose | null = null
          let mix: skinning.BonePose | null = null
          if (found >= 0) {
            leaver.taken[found] = 1
            was = takePose(kind.skeleton)
            copyPose(leaver.pose[found]!, was)
            mix = takePose(kind.skeleton)
          }
          // the motion it died with: the ledger's (the crowd's velocity and push), else the one the drawing saw
          const vx = data.vx ?? (found >= 0 ? leaver.vx[found]! : 0)
          const vz = data.vz ?? (found >= 0 ? leaver.vz[found]! : 0)
          const n = fallSideOf(vx, vz, data.yaw, id)
          held = { body, kind: k, seen: frameNo, side: n, pace: 1 + CORPSE_PACE_SPREAD * (2 * unit(id, 0, SALT.PACE) - 1), from: was, mixed: mix, last: null, x: data.x, z: data.z }
          corpseBodies.set(entry.id, held)
        } else held.seen = frameNo
        drawn++
        const fall = fallOf(kind, held.side)
        // the fall from where the body is off balance, at the corpse's pace; the body goes on at the speed it died with until its trunk lands, then slides to a stop
        const start = fall.start ?? 0
        const t = start + entry.age * held.pace
        const speed = Math.hypot(data.vx ?? 0, data.vz ?? 0)
        const slide = deathSlideOf(speed, Math.max(0, ((fall.landed ?? fall.duration) - start) / held.pace), entry.age)
        // past the fall, the slide and the fade the pose holds: its bones are written again only when it is new, still falling, sliding or sinking
        if (!isNew && entry.sink === 0 && t > fall.duration + 0.1 && !slide.moving && entry.age > CROSS_FADE) continue
        const along = speed > 1e-6 ? slide.distance / speed : 0
        place.x = data.x + (data.vx ?? 0) * along
        place.z = data.z + (data.vz ?? 0) * along
        held.x = place.x
        held.z = place.z
        place.y = (groundAt ? groundAt(place.x, place.z) : 0) - entry.sink * CORPSE_SINK_DEPTH
        place.yaw = data.yaw
        let pose = frameAt(fall, t)
        if (held.from && held.mixed && entry.age < CROSS_FADE) {
          const u = entry.age / CROSS_FADE
          blendPose(held.from, pose, u * u * (3 - 2 * u), held.mixed)
          pose = held.mixed
        }
        held.last = pose
        gpu.set(held.body, pose, place)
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
          // its own phase and cadence from its id, as an agent's from its identity
          const id = identityOfName(civilian.id)
          civilianBodies.set(civilian, (held = { body, t: unit(id, 0, SALT.PHASE), seen: frameNo, cadence: 1 + RATE_SPREAD * (2 * unit(id, 0, SALT.RATE) - 1), running: false, pose: null }))
        } else held.seen = frameNo
        const speed = Math.hypot(civilian.vx, civilian.vz)
        const running = speed > Math.sqrt(kind.walkSpeed * kind.runSpeed) + (held.running ? -GAIT_BAND / 2 : GAIT_BAND / 2) && kind.run !== null
        held.running = running
        const table = speed < MOVING ? null : running ? kind.run : kind.walk
        let pose = kind.idle!.frames[0]!
        if (table) {
          held.t = (held.t + (dt * held.cadence * Math.min(MAX_RATE, Math.max(MIN_RATE, speed / (running ? kind.runSpeed : kind.walkSpeed)))) / table.duration) % 1
          pose = frameAt(table, held.t * table.duration)
        }
        drawn++
        place.x = civilian.x
        place.z = civilian.z
        place.y = groundAt ? groundAt(civilian.x, civilian.z) : 0
        place.yaw = civilian.yaw
        held.pose = pose
        gpu.set(held.body, pose, place)
      }
      for (const [civilian, held] of civilianBodies)
        if (held.seen !== frameNo) {
          gpu.remove(held.body)
          civilianBodies.delete(civilian)
        }
      for (const [id, held] of corpseBodies) if (held.seen !== frameNo) forgetCorpse(id, held)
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
      return kinds.map((kind) => ({
        ready: kind.ready,
        fall: kind.fall !== null,
        clips: [...(kind.walk ? [HORDE_CLIPS.walk] : []), ...(kind.run ? [HORDE_CLIPS.run] : []), ...HORDE_CLIPS.strikes.slice(0, kind.strikes.length)],
        rises: SIDES.flatMap((name, n) => (kind.rises[n] ? [pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[name] })!.up] : [])),
      }))
    },
    clipOf(i) {
      return bodies[i] ? CLIP_NAMES[clip[i]!]! : 'none'
    },
    poseOf(i) {
      return bodies[i] ? shown[i]! : null
    },
    civilianPoseOf(civilian) {
      return civilianBodies.get(civilian)?.pose ?? null
    },
    corpsePoseOf(id) {
      return corpseBodies.get(id)?.last ?? null
    },
    corpsePlaceOf(id) {
      const held = corpseBodies.get(id)
      return held ? { x: held.x, z: held.z } : null
    },
    dispose() {
      alive = false
      gpu.dispose()
      bodies.fill(null)
      shown.fill(null)
      from.fill(null)
      mixed.fill(null)
      leaver.pose.fill(null)
      spare.length = 0
      corpseBodies.clear()
      civilianBodies.clear()
    },
  }
}
