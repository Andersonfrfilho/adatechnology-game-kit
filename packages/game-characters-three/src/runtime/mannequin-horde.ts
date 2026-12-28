import { CORPSE_SINK_DEPTH, skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import { BALANCE, CARRIED_BODY, CROWD_DEFAULTS, FALL_SIDE, FREE_SLOT, STATE, corpsePlaceAt, fallSideOf, hitSecondsOf, mix32, unit } from '@adatechnology/game-crowd'
import type { Corpse, CrowdStore, ThrownPool } from '@adatechnology/game-crowd'

import { defaultHairOf } from '../mannequin'
import type { HairStyle, MannequinColors } from '../mannequin'
import { createMannequinCrowd } from '../mannequin-gpu'
import type { CrowdBody, CrowdLook, CrowdSolve, MannequinClothes, MannequinCrowd } from '../mannequin-gpu'
import { CROSS_FADE, naturalSpeedOf } from '../avatar/mannequin-avatar'
import type { THREE_NS, Three } from '../three'
import { animationsFor, askGroundKeys, playerSkeletonOf, solveHere } from './player-mannequin'

/**
 * The horde of `game-crowd` drawn as mannequins on the GPU (owner, 2026-12-21: "o boneco novo é o único corpo"; spec of the hordes, 2026-12-20). This file only draws: the crowd decides where
 * each agent goes, whom it chases and when it attacks; each agent is a body of the mannequin crowd (`createMannequinCrowd`: one bake per kind of body, off the frame, every body of a kind in one
 * draw call per surface) posed by what the store says it does:
 * - on its feet, by its speed (`renderSpeed`): the rest, the walk or the run of the body's catalogue, at the rate that keeps its feet on the floor (`naturalSpeedOf`), the walk and the run apart
 *   by a band of `GAIT_BAND` m/s around the mean of their speeds; each agent with its own phase and its own cadence (`RATE_SPREAD` around the rate), from its identity: no two step together;
 * - chasing with the target within reach of its fist (`strikeEnterOf`: the reach the strike clip measures and a step), or grabbing: a strike of the catalogue (the cross or the jab, by identity) looped;
 * - knocked down (`BALANCE.FALLEN`): the limp fall of a knockout (`fallClipsOf`, cause `knockout`: never the `lie_down` clip) to the side the crowd says (`store.fallSide`), held on the floor;
 *   getting up, the knockout's own get-up clip of that side (`up`), at its own pace (the crowd lets the body go when the longest of them is over, and stands it where the clip leaves it,
 *   `getUpExits`: what follows begins from the pose it had there, taken to the agent's new place);
 * - dead while getting up: limp from the pose it had, to the lying pose its trunk is turned to (`restOf`);
 * - thrown by a blast (`crowd.thrown`), alive or dead: where the crowd has it in the air, limp and turning, laid flat by the time it lands (`flightPose`);
 * - dead (a corpse of the ledger): the fall of the side the ledger says, from the pose it had when it died and from as far down as it already was (`corpseStartOf`), at a pace of its own, held on
 *   the floor while the corpse lasts. All of it is read from the ledger: a corpse out of view and back is the same.
 * - hit by a round (`store.hitLeft`, `Corpse.flinch`): the jerk of the part hit laid over whatever it plays (`skeleton.flinchPose`), the fall it dies of included; only a body that reacts poses
 *   again for it. The fades go on under it, from the pose without it.
 * Every change of clip is a cross-fade of `CROSS_FADE` s (the player's avatar's) from the pose the body showed, the death included, mixed at the joints (`skeleton.mixPoses`); into a
 * knockout (knocked down or dead) the arms have no tone and fall on the SDK's clock (`LIMP_ARMS_DROP`).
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
  /** The bodies in the air (`Crowd.thrown`); left out, a thrown agent is drawn falling where the store has it, and a dead one not until it lands. */
  readonly thrown?: ThrownPool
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
  /** The pose the dead body in slot `slot` of the thrown was last written with, its height in it (null when it is not drawn). */
  flightPoseOf(slot: number): skinning.BonePose | null
  /** The pose corpse `id` of the ledger was last written with (null when it is not drawn). */
  corpsePoseOf(id: number): skinning.BonePose | null
  /** Where corpse `id` was last drawn (its place in the ledger and the slide of the motion it died with), or null. */
  corpsePlaceOf(id: number): { readonly x: number; readonly z: number } | null
  /** Metres from the camera, on the ground, past which no body is drawn. */
  readonly drawDistance: number
  dispose(): void
}

/** The mannequin's own colours, a man and a woman: the plain horde. */
export const PLAIN_HORDE_LOOKS: readonly HordeLook[] = [{ sex: 'male' }, { sex: 'female' }]

/** The clips of a kind: the gaits, the strikes the attack loops, the fall and the lying face down, held (`prone`: where a body that dies on its hands and knees ends; ground clips: their keys asked off the frame; a knockout's, a down and an up for each side). */
export const HORDE_CLIPS = { walk: 'walk', run: 'run', strikes: ['punch_right', 'jab'], fall: { cause: 'knockout' }, prone: 'prone_idle' } as const
/** The sides a knockout throws a body to, in the order of the kind's tables (`KNOCKOUT_CLIPS`). */
const SIDES = ['back', 'left', 'right'] as const
const SIDE_DIRECTION: Readonly<Record<(typeof SIDES)[number], readonly [number, number]>> = { back: [0, -1], left: [1, 0], right: [-1, 0] }

/** Samples per second of a clip's table, and the samples of a gait cycle. */
const SAMPLES_PER_SECOND = 30
/** A fall's: at 30 the pelvis landing goes 11 cm from one sample to the next. */
const FALL_SAMPLES_PER_SECOND = 60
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
/** Seconds over which the weight of a body that a round jerks passes from foot to foot. */
const LOAD_SECONDS = 0.1
/**
 * Design values, no source: a fall begins where the pelvis has sunk under `OFF_BALANCE` of its standing height (the knees have given: the first 0.24 s of a knockout clip are a body still
 * upright, which a body that dies running is not) and the trunk lands when the pelvis is under `LANDED` of it. A body that dies moving slides on to where the crowd says it lies
 * (`corpsePlaceAt`, the crowd's `corpseLandingSeconds`).
 */
const OFF_BALANCE = 0.9
const LANDED = 0.4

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

/** The salts of the draws by identity (the drawing's own: `unit` of game-crowd, never the crowd's stream). */
const SALT = { PHASE: 0x9a5e1, RATE: 0x7a7e2, STRIKE: 0x5b1c3, PACE: 0xc0a5e } as const
/** The agents that leave their row in a frame remembered (a death, a removal: the last agent takes the row). */
const LEAVERS = 128

const NO_CLIP = 0
const RISE_CLIP = 6
const THROWN_CLIP = 8
const CLIP_NAMES = ['none', 'idle', 'walk', 'run', 'strike', 'fall', 'rise', 'dead', 'thrown'] as const
const FADE_DONE = 1e9
type ClipCode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/** A clip sampled for one body: its posed skeletons from 0 to `duration` (a cycle: the last sample is the first's neighbour). */
type Table = {
  readonly frames: readonly pure.MixablePose[]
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
  /** Lying face down (one pose), once its keys are back. */
  prone: pure.MixablePose | null
  /** The target's distance (squared) the strike begins and ends at. */
  strikeEnter2: number
  strikeLeave2: number
  walkSpeed: number
  runSpeed: number
  ready: boolean
}

type Placed = { x: number; y: number; z: number; yaw: number }

/** A clip of the catalogue sampled for `skeleton`: `samples` evenly over its duration (a ground clip placed on the floor by its frame). */
export const sampleClip = (skeleton: pure.Skeleton, animation: pure.BodyAnimation | pure.ground.GroundAnimation, samples: number, cyclic: boolean): Table => {
  const compiled = pure.compileSequence(skeleton, animation)
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const isGround = pure.ground.isGroundAnimation(animation)
  const volume = isGround ? pure.ground.groundOf(skeleton).volume : null
  const frames: pure.MixablePose[] = []
  const last = cyclic ? samples : samples - 1
  for (let k = 0; k < samples; k++) {
    const t = Math.min(animation.duration - 1e-6, (k / Math.max(1, last)) * animation.duration)
    pure.samplePose(compiled, t, pose)
    if (isGround && volume) {
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(volume, animation, t, posed)
    } else pure.poseSkeleton(skeleton, pose, posed, pure.standOf(compiled.sequence))
    frames.push(pure.mixablePoseOf(skeleton, posed))
  }
  return { frames, duration: animation.duration, cyclic }
}

/**
 * A knockout's fall as the SDK moves it (`fallMotionOf`: the joints in sequence, no faster than a body falls), from its start until it lies still. Sampled from the clip alone it went from standing
 * to the floor at the clip's own pace, eased at every posture: the pelvis down 70 cm in 0.17 s, under half of a free fall's time.
 */
export const sampleFall = (skeleton: pure.Skeleton, animation: pure.ground.GroundAnimation, direction: readonly [number, number]): Table => {
  const motion = pure.fallMotionOf(skeleton, pure.fallOf(skeleton, { cause: HORDE_CLIPS.fall.cause, direction, energy: 1 })!)
  const volume = pure.ground.groundOf(skeleton).volume
  const pose = pure.createPose(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const samples = Math.ceil(motion.settle * FALL_SAMPLES_PER_SECOND) + 1
  const frames: pure.MixablePose[] = []
  for (let k = 0; k < samples; k++) {
    const t = motion.sample((k / (samples - 1)) * motion.settle, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(volume, animation, t, posed)
    frames.push(pure.mixablePoseOf(skeleton, posed))
  }
  return { frames, duration: motion.settle, cyclic: false }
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

const TURN = 2 * Math.PI
/** Seconds until a body at height `y` going up at `vy` is on the floor (the crowd's flight: gravity alone). */
const secondsToLand = (y: number, vy: number): number => {
  const g = CROWD_DEFAULTS.numbers.gravity
  return (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, y))) / g
}

/**
 * Design values, no source: a body that dies getting up goes limp from the pose it had. Its pelvis falls freely; its limbs unfold over `LIMP_UNFOLD` s more, and wait up to `LIMP_ROLL` s (a
 * quarter turn or more of roll) while it rolls over, as limbs unfolded under it would push it up.
 */
const LIMP_UNFOLD = 0.3
const LIMP_ROLL = 0.2

/**
 * The second of `fall` a corpse begins at, by how it died (`Corpse.balance`): on its feet, off balance; already down, as far into the fall as it was; from a flight, lying. A dead body never
 * comes up to go down.
 */
const corpseStartOf = (fall: Table, data: Corpse): number => {
  const start = fall.start ?? 0
  if (data.balance === BALANCE.FALLEN) return start + (data.balanceSeconds ?? 0)
  return data.balance === BALANCE.THROWN || data.balance === BALANCE.GETTING_UP ? fall.duration : start
}

const copyPose = (from: pure.MixablePose, to: pure.MixablePose): void => {
  to.position.set(from.position)
  to.orientation.set(from.orientation)
  to.angles.set(from.angles)
  to.low = from.low
}

const copyPlace = (from: Placed, to: Placed): void => {
  to.x = from.x
  to.y = from.y
  to.z = from.z
  to.yaw = from.yaw
}

/** `pose`, drawn at `was`, as the same body in the world drawn at `now`. */
const seenFrom = (skeleton: pure.Skeleton, pose: pure.MixablePose, was: Placed, now: Placed): void => {
  const c = Math.cos(now.yaw)
  const s = Math.sin(now.yaw)
  const dx = was.x - now.x
  const dz = was.z - now.z
  pure.movePose(skeleton, pose, c * dx - s * dz, was.y - now.y, s * dx + c * dz, was.yaw - now.yaw)
}

/** `pose` if it has room for `skeleton`'s bones, else a new one (made once per row, never per frame). */
const fitted = (pose: pure.MixablePose | null, skeleton: pure.Skeleton): pure.MixablePose => (pose && pose.position.length === skeleton.count * 3 && pose.angles.length === skeleton.poseSize ? pose : pure.createMixablePose(skeleton))

/** A stable 32-bit identity of a name (FNV-1a, then the crowd's `mix32`): a civilian's, made once when it is first drawn. */
const identityOfName = (name: string): number => {
  let hash = 0x811c9dc5
  for (let k = 0; k < name.length; k++) hash = Math.imul(hash ^ name.charCodeAt(k), 0x01000193)
  return mix32(hash >>> 0)
}

/** The strike of the kind an agent throws (the cross or the jab), by its identity. */
const strikeOf = (identity: number, kind: Kind): number => Math.floor(unit(identity, 0, SALT.STRIKE) * kind.strikes.length) % kind.strikes.length

/** The sample of `table` at `t` seconds (a cycle wraps, a clip once holds its last). */
const frameAt = (table: Table, t: number): pure.MixablePose => {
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
    // the strike's reach is measured once its clips are sampled (`sampleKind`), before the kind is ready
    return { look, skeleton, crowdLook, idle: null, walk: null, run: null, strikes: [], falls: [null, null, null], rises: [null, null, null], fall: null, prone: null, strikeEnter2: 0, strikeLeave2: 0, walkSpeed: 1, runSpeed: 2.4, ready: false }
  }
  const kinds: Kind[] = looks.map(kindOf)
  const civilianKinds: Kind[] = options.civilians ? (options.civilianLooks && options.civilianLooks.length > 0 ? options.civilianLooks : PLAIN_HORDE_LOOKS).map(kindOf) : []
  const civilianBodies = new Map<HordeCivilian, { readonly body: CrowdBody; t: number; seen: number; readonly cadence: number; running: boolean; pose: pure.MixablePose | null }>()

  // per agent (by its index in the store): its body, its kind, its clip and that clip's clock (a gait's: its phase, 0 to 1), whose it is (`identity`), its cadence,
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
  const fade = new Float32Array(capacity).fill(FADE_DONE)
  const from: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  const mixed: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  const shown: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  // the pose a body that was hit is drawn in: what it shows (`shown`) with its jerk over it; null while nothing hit it
  const jerked: (pure.MixablePose | null)[] = new Array<pure.MixablePose | null>(capacity).fill(null)
  const isJerked = new Uint8Array(capacity)
  // the share of a jerked body its left foot carries, eased (`skeleton.flinchLoadOf`)
  const load = new Float64Array(capacity)
  // the bodies that left their row (or their slot of the thrown) this frame: whose, their clip, and the pose they showed
  const leaver = {
    count: 0,
    identity: new Uint32Array(LEAVERS),
    taken: new Uint8Array(LEAVERS),
    pose: new Array<pure.MixablePose | null>(LEAVERS).fill(null),
    clip: new Uint8Array(LEAVERS),
    clipT: new Float32Array(LEAVERS),
    attackOn: new Uint8Array(LEAVERS),
    runOn: new Uint8Array(LEAVERS),
  }
  // where each agent was last drawn (`leaver`: where it was before it left its row)
  const drawnAt = Array.from({ length: capacity }, (): Placed => ({ x: 0, y: 0, z: 0, yaw: 0 }))
  const leaverAt = Array.from({ length: LEAVERS }, (): Placed => ({ x: 0, y: 0, z: 0, yaw: 0 }))
  let lastN = 0
  type CorpseDrawn = {
    readonly body: CrowdBody
    readonly kind: number
    seen: number
    readonly side: number
    readonly pace: number
    /** The second of its fall it began at (`corpseStartOf`). */
    readonly start: number
    /** The lying pose a body that died getting up goes limp to (`restOf`, turned to its heading), or null: it falls by its clip. */
    readonly rest: pure.MixablePose | null
    readonly from: pure.MixablePose | null
    readonly mixed: pure.MixablePose | null
    /** Its pose with the jerk of the round it died of (`Corpse.flinch`), or null. */
    readonly jerked: pure.MixablePose | null
    /** The share its left foot carries, eased (`skeleton.flinchLoadOf`). */
    load: number
    last: pure.MixablePose | null
    /** Where it was last drawn (the ledger's place and the slide of its death's motion). */
    x: number
    z: number
  }
  const corpseBodies = new Map<number, CorpseDrawn>()
  // per slot of `crowd.thrown`: whose flight it is, for how long it has been drawn, the turn its spin loses over the flight so that it lands flat, and its pose; for a dead body, which has no row
  // in the store, also its GPU body and the change from the pose it died in
  type Flight = { on: boolean; identity: number; seconds: number; pitch: number; roll: number; pose: pure.MixablePose | null; body: CrowdBody | null; kind: number; fade: number; from: pure.MixablePose | null; mixed: pure.MixablePose | null; shown: pure.MixablePose | null }
  const thrown = crowd.thrown
  const flights: Flight[] = Array.from({ length: thrown?.size ?? 0 }, () => ({ on: false, identity: 0, seconds: 0, pitch: 0, roll: 0, pose: null, body: null, kind: -1, fade: FADE_DONE, from: null, mixed: null, shown: null }))
  // the poses of corpses gone, to the next (a death is an event, not a frame: still, nothing made per death once the pool holds enough)
  const spare: pure.MixablePose[] = []
  const takePose = (skeleton: pure.Skeleton): pure.MixablePose => {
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
    kind.idle = { frames: [pure.mixablePoseOf(kind.skeleton, rest)], duration: 1, cyclic: true }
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
   * Asks the keys of a knockout's clips off the frame (a down and an up for each side) and samples each once they are back: the fall as the SDK moves it (`sampleFall`), the get-up at the
   * clip's own pace.
   */
  const fallOfKind = (kind: Kind): Promise<void> => {
    const animationOf = animationsFor(kind.skeleton)
    const ground = (id: string, direction?: readonly [number, number]): Promise<Table | null> =>
      new Promise((resolve) => {
        const sample = (): void => {
          const animation = animationOf(id)
          if (!alive || !animation || !pure.ground.groundKeysReady(kind.skeleton, id)) return resolve(null)
          if (direction && pure.ground.isGroundAnimation(animation)) return resolve(sampleFall(kind.skeleton, animation, direction))
          resolve(sampleClip(kind.skeleton, animation, Math.max(2, Math.ceil(animation.duration * SAMPLES_PER_SECOND)), false))
        }
        askGroundKeys(kind.skeleton, id, animationOf, solve ?? solveHere, () => alive, sample)
      })
    return Promise.all([
      ground(HORDE_CLIPS.prone).then((table) => void (kind.prone = table?.frames[0] ?? null)),
      ...SIDES.map(async (side, n) => {
        const clips = pure.fallClipsOf({ cause: HORDE_CLIPS.fall.cause, direction: SIDE_DIRECTION[side] })
        if (!clips) return
        const down = await ground(clips.down, SIDE_DIRECTION[side])
        kind.falls[n] = down ? { ...down, ...fallMarksOf(kind.skeleton, down) } : null
        kind.rises[n] = await ground(clips.up)
        if (n === 0) kind.fall = kind.falls[0]!
      }),
    ]).then(() => {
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
    isJerked[i] = 0
  }

  /** Body `identity` of kind `k` left where it was drawn: the pose it showed is kept for this frame, for whatever draws it next. Its place among the leavers, or -1. */
  const remember = (identity: number, k: number, pose: pure.MixablePose | null, was: ClipCode): number => {
    if (leaver.count >= LEAVERS || !pose || k < 0) return -1
    const l = leaver.count++
    leaver.identity[l] = identity
    leaver.taken[l] = 0
    leaver.clip[l] = was
    copyPose(pose, (leaver.pose[l] = fitted(leaver.pose[l]!, kinds[k]!.skeleton)))
    return l
  }
  /** The leaver that is body `identity`, taken, or -1. */
  const takeLeaver = (identity: number): number => {
    for (let l = 0; l < leaver.count; l++)
      if (!leaver.taken[l] && leaver.identity[l] === identity) {
        leaver.taken[l] = 1
        return l
      }
    return -1
  }

  /** The agent of row `i` left it (dead, removed, or moved to another row): what it was is kept for this frame. */
  const leave = (i: number): void => {
    owned[i] = 0
    const l = remember(owner[i]!, bodyKind[i]!, shown[i]!, clip[i]! as ClipCode)
    if (l < 0) return
    copyPlace(drawnAt[i]!, leaverAt[l]!)
    leaver.clipT[l] = clipT[i]!
    leaver.attackOn[l] = attackOn[i]!
    leaver.runOn[l] = runOn[i]!
  }

  /** Row `i` has a new agent: one that moved from another row goes on with its clip and fades from the pose it showed; a new one starts afresh. */
  const adopt = (i: number, kind: Kind): void => {
    const id = crowd.store.identity[i]!
    owner[i] = id
    owned[i] = 1
    cadence[i] = 1 + RATE_SPREAD * (2 * unit(id, 0, SALT.RATE) - 1)
    const l = takeLeaver(id)
    if (l >= 0) {
      clip[i] = leaver.clip[l]!
      clipT[i] = leaver.clipT[l]!
      attackOn[i] = leaver.attackOn[l]!
      runOn[i] = leaver.runOn[l]!
      const was = (from[i] = fitted(from[i]!, kind.skeleton))
      copyPose(leaver.pose[l]!, was)
      copyPlace(leaverAt[l]!, drawnAt[i]!)
      shown[i] = was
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

  /**
   * Body `identity` in slot `slot` of the thrown, in the pose of its fall turned as the crowd's flight turns it, at the height the flight has it. The spin is a draw that knows nothing of the
   * floor: what it would be off flat at the landing is taken from it bit by bit over the whole flight, so the body lands lying on `side`, as the ledger and the store say, with no snap.
   */
  const flightPose = (kind: Kind, slot: number, side: number, dt: number): pure.MixablePose => {
    const flight = flights[slot]!
    const pool = thrown!
    const y = pool.y[slot]!
    const left = secondsToLand(y, pool.vy[slot]!)
    if (!flight.on || flight.identity !== pool.identity[slot]) {
      flight.on = true
      flight.identity = pool.identity[slot]!
      flight.seconds = 0
      const pitch = pool.pitch[slot]! + pool.spinPitch[slot]! * left
      const roll = pool.roll[slot]! + pool.spinRoll[slot]! * left
      flight.pitch = pitch - Math.round(pitch / TURN) * TURN
      flight.roll = roll - Math.round(roll / TURN) * TURN
    } else flight.seconds += dt
    const done = left > 0 ? flight.seconds / (flight.seconds + left) : 1
    const fall = fallOf(kind, side)
    const out = (flight.pose = fitted(flight.pose, kind.skeleton))
    pure.tumblePose(kind.skeleton, frameAt(fall, (fall.start ?? 0) + flight.seconds), pool.pitch[slot]! - flight.pitch * done, pool.roll[slot]! - flight.roll * done, y, out)
    return out
  }
  /** The slot of the thrown agent `i` flies in, or -1 (not flying, or the drawing has no pool to read). */
  const slotOf = (i: number): number => {
    const slot = crowd.store.balance[i] === BALANCE.THROWN ? crowd.store.thrown[i]! : -1
    return thrown && slot >= 0 && thrown.agent[slot] === i ? slot : -1
  }

  /** Whose body a corpse is, for its own draws: the agent's identity, or one made from its seed (a body that was not an agent). */
  const corpseIdentityOf = (data: Corpse): number => data.identity ?? Math.floor(data.seed * 0x19999999) >>> 0
  /** The side a corpse lies on: the ledger's. */
  const sideOf = (data: Corpse): number => data.side ?? fallSideOf(data.vx ?? 0, data.vz ?? 0, data.yaw, corpseIdentityOf(data))

  /** What agent `i` plays this frame and the sample of it; a change of clip keeps the pose it showed to fade from. */
  const agentPose = (kind: Kind, i: number, dt: number, target: HordeFrame['target']): pure.MixablePose => {
    const store = crowd.store
    const id = owner[i]!
    const balance = store.balance[i]!
    const was = clip[i]! as ClipCode
    const speed = store.renderSpeed[i]!
    const slot = slotOf(i)
    const side = store.fallSide[i]!
    let next: ClipCode
    if (slot >= 0) next = kind.fall ? THROWN_CLIP : 1
    else if (balance === BALANCE.FALLEN || balance === BALANCE.THROWN) next = kind.fall ? 5 : 1
    else if (balance === BALANCE.GETTING_UP) next = kind.fall ? RISE_CLIP : 1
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
        // the crowd has stood it where the rise left it: the same body, seen from there
        if (was === RISE_CLIP) seenFrom(kind.skeleton, kept, drawnAt[i]!, place)
        fade[i] = 0
      } else fade[i] = FADE_DONE
      const gait = next === 2 || next === 3
      // a gait goes on from where the other was (walk and run share the phase), else it starts at the agent's own phase; a strike at its own moment; a fall and a get-up
      // from as far as the crowd has them (their start, when the drawing saw them begin)
      if (gait && !(was === 2 || was === 3)) clipT[i] = unit(id, 0, SALT.PHASE)
      else if (next === 4) clipT[i] = unit(id, 1, SALT.STRIKE) * kind.strikes[strikeOf(id, kind)]!.duration
      // a body knocked down is already off balance: the fall starts there (its motion is the crowd's: it slides on the push); one that came down from a flight lies already
      else if (next === 5) clipT[i] = store.landed[i] ? fallOf(kind, side).duration : (fallOf(kind, side).start ?? 0) + store.balanceTimer[i]!
      else if (next === RISE_CLIP) clipT[i] = kind.rises[side] ? store.balanceTimer[i]! : was === 5 ? Math.min(clipT[i]!, fallOf(kind, side).duration) : fallOf(kind, side).duration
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
        return frameAt(fallOf(kind, side), clipT[i]!)
      case RISE_CLIP: {
        const rise = kind.rises[side]
        if (rise) {
          clipT[i] = Math.min(rise.duration, clipT[i]! + dt)
          return frameAt(rise, clipT[i]!)
        }
        // no get-up clip yet: the fall played back
        clipT[i] = Math.max(0, clipT[i]! - dt)
        return frameAt(fallOf(kind, side), clipT[i]!)
      }
      case THROWN_CLIP:
        return flightPose(kind, slot, side, dt)
      default:
        return kind.idle!.frames[0]!
    }
  }

  /**
   * `out` the pose `seconds` into the change from `was` to `sample`: a cross-fade of `CROSS_FADE` s, eased. Into a knockout (`limp`) the arms have no tone: they fall from where they were over
   * `LIMP_ARMS_DROP` s, as an arm dropped from the shoulder does (the rule of the SDK's fall motion).
   */
  const fadeInto = (skeleton: pure.Skeleton, was: pure.MixablePose, sample: pure.MixablePose, seconds: number, limp: boolean, out: pure.MixablePose): void => {
    const u = Math.min(1, seconds / CROSS_FADE)
    const eased = u * u * (3 - 2 * u)
    pure.mixPoses(skeleton, was, sample, eased, out, limp ? Math.min(1, (seconds / pure.LIMP_ARMS_DROP) ** 2) : eased)
  }
  /** Seconds a change of clip lasts: into a knockout, until the limp arms are down. */
  const fadeSecondsOf = (limp: boolean): number => (limp ? Math.max(CROSS_FADE, pure.LIMP_ARMS_DROP) : CROSS_FADE)

  /** The lying pose a body in `pose` goes limp to: on its back or face down when its trunk is within 45 degrees of facing up or down, else on the side it is nearer to. */
  const restOf = (kind: Kind, pose: pure.MixablePose): pure.MixablePose => {
    const q = pose.orientation
    // the height of the trunk's front (+z of the pelvis)
    const up = 2 * (q[1]! * q[2]! - q[3]! * q[0]!)
    const lying = (n: number): pure.MixablePose => {
      const { frames } = fallOf(kind, n)
      return frames[frames.length - 1]!
    }
    if (up > Math.SQRT1_2) return lying(FALL_SIDE.back)
    if (up < -Math.SQRT1_2 && kind.prone) return kind.prone
    const left = lying(FALL_SIDE.left)
    const right = lying(FALL_SIDE.right)
    return pure.tiltBetween(pose, left) <= pure.tiltBetween(pose, right) ? left : right
  }
  /** `out` the body of `was` gone limp for `seconds` on its way to `rest`; true once it lies there. */
  const goLimp = (skeleton: pure.Skeleton, was: pure.MixablePose, rest: pure.MixablePose, seconds: number, out: pure.MixablePose): boolean => {
    const drop = Math.sqrt((2 * was.position[1]!) / CROWD_DEFAULTS.numbers.gravity)
    if (seconds >= drop + LIMP_UNFOLD) return true
    const wait = LIMP_ROLL * Math.min(1, pure.tiltBetween(was, rest) / (Math.PI / 2))
    const u = Math.max(0, (seconds - wait) / (drop + LIMP_UNFOLD - wait))
    const unfolded = u * u * (3 - 2 * u)
    pure.mixPoses(skeleton, was, rest, unfolded, out, unfolded, Math.min(1, (seconds / drop) ** 2))
    return false
  }

  /** The pose agent `i` shows: the sample, or during a fade its mix with the pose it showed at the change. */
  const shownPose = (kind: Kind, i: number, sample: pure.MixablePose): pure.MixablePose => {
    const was = from[i]
    const limp = clip[i] === 5 || clip[i] === THROWN_CLIP
    if (!was || fade[i]! >= fadeSecondsOf(limp)) return sample
    const out = (mixed[i] = fitted(mixed[i]!, kind.skeleton))
    fadeInto(kind.skeleton, was, sample, fade[i]!, limp, out)
    // in the air the body is where the flight has it, whatever pose it is leaving
    if (clip[i] === THROWN_CLIP) pure.liftPose(out, sample.position[1]!)
    return out
  }

  /** The pose agent `i` is drawn in: `pose`, with the jerk of the rounds that hit it lately. */
  const jerkedPose = (kind: Kind, i: number, dt: number, pose: pure.MixablePose): pure.MixablePose => {
    const { store } = crowd
    const wasJerked = isJerked[i] === 1
    isJerked[i] = store.hitLeft[i]! > 0 ? 1 : 0
    if (!isJerked[i]) return pose
    const carried = pure.flinchLoadOf(kind.skeleton, pose)
    load[i] = wasJerked ? load[i]! + (carried - load[i]!) * (1 - Math.exp(-dt / LOAD_SECONDS)) : carried
    const out = (jerked[i] = fitted(jerked[i]!, kind.skeleton))
    pure.flinchPose(kind.skeleton, pose, store.flinch, i * pure.FLINCH_SIZE, hitSecondsOf(store, i), out, load[i]!)
    return out
  }

  const forgetCorpse = (id: number, held: CorpseDrawn): void => {
    gpu.remove(held.body)
    if (held.from) spare.push(held.from)
    if (held.mixed) spare.push(held.mixed)
    if (held.rest) spare.push(held.rest)
    if (held.jerked) spare.push(held.jerked)
    corpseBodies.delete(id)
  }

  /** Slot `slot` holds no dead body any more (it landed, or the slot is another's): its pose goes to its corpse, its GPU body away. */
  const endFlight = (slot: number): void => {
    const flight = flights[slot]!
    flight.on = false
    if (!flight.body) return
    remember(flight.identity, flight.kind, flight.shown, THROWN_CLIP)
    gpu.remove(flight.body)
    flight.body = null
    flight.shown = null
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
      for (let slot = 0; slot < flights.length; slot++) if (flights[slot]!.on && (thrown!.agent[slot] === FREE_SLOT || flights[slot]!.identity !== thrown!.identity[slot])) endFlight(slot)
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
        place.x = store.x[i]!
        place.z = store.z[i]!
        // a flight's height is in its pose
        const flies = slotOf(i) >= 0 && kind.fall !== null
        place.y = groundAt ? groundAt(place.x, place.z) : flies ? 0 : store.y[i]!
        place.yaw = store.renderYaw[i]!
        const sample = agentPose(kind, i, dt, frame.target)
        copyPlace(place, drawnAt[i]!)
        drawn++
        // a far body writes its bones one frame in `farEvery`; on the others they only go to its place. One that a round jerks is over in a few frames: it writes every one, and the one it is over in
        if (!fresh && !flies && !isJerked[i] && store.hitLeft[i]! <= 0 && d2 > full2 && (frameNo + i) % farEvery !== 0) {
          gpu.move(bodies[i]!, place)
          continue
        }
        const pose = shownPose(kind, i, sample)
        shown[i] = pose
        gpu.set(bodies[i]!, jerkedPose(kind, i, dt, pose), place)
      }
      // the dead still in the air: they left the store when they died and are in the ledger only when they land
      for (let slot = 0; slot < flights.length; slot++) {
        const data = thrown!.agent[slot] === CARRIED_BODY ? thrown!.corpse[slot] : null
        if (!data) continue
        const flight = flights[slot]!
        const k = hordeKindOf(data.height, kinds.length)
        const kind = kinds[k]!
        const x = thrown!.x[slot]!
        const z = thrown!.z[slot]!
        if (seen(x, z) < 0 || !kind.ready || !kind.fall) {
          if (flight.body) gpu.remove(flight.body)
          flight.body = null
          flight.shown = null
          continue
        }
        if (!flight.body) {
          flight.body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!flight.body) continue
          flight.kind = k
          const l = takeLeaver(thrown!.identity[slot]!)
          // one that was already drawn flying goes on as it was; else it leaves the ground from the pose it showed
          flight.fade = l >= 0 && leaver.clip[l] !== THROWN_CLIP ? 0 : FADE_DONE
          if (l >= 0) copyPose(leaver.pose[l]!, (flight.from = fitted(flight.from, kind.skeleton)))
        } else if (flight.fade < FADE_DONE) flight.fade += dt
        let pose = flightPose(kind, slot, sideOf(data), dt)
        if (flight.fade < fadeSecondsOf(true)) {
          const out = (flight.mixed = fitted(flight.mixed, kind.skeleton))
          fadeInto(kind.skeleton, flight.from!, pose, flight.fade, true, out)
          pure.liftPose(out, pose.position[1]!)
          pose = out
        }
        flight.shown = pose
        drawn++
        place.x = x
        place.z = z
        place.y = groundAt ? groundAt(x, z) : 0
        place.yaw = data.yaw
        gpu.set(flight.body, pose, place)
      }
      // the dead: a knockout's fall from the moment they died (from the pose they showed, when the drawing saw them die), held on the floor
      for (const entry of crowd.corpses.entries) {
        const { data } = entry
        const k = hordeKindOf(data.height, kinds.length)
        const kind = kinds[k]!
        let held = corpseBodies.get(entry.id)
        // the ledger's place is where the body ends; it is drawn, and seen, where it is now on the way there from where it died
        corpsePlaceAt(data, entry.age, place)
        if (seen(place.x, place.z) < 0 || !kind.ready || !kind.fall) {
          if (held) forgetCorpse(entry.id, held)
          continue
        }
        if (!held) {
          const body = gpu.add(kind.skeleton, kind.crowdLook, store.capacity)
          if (!body) continue
          // a corpse falls once and holds on the floor: a level of detail lower than a body on its feet
          gpu.setStill(body, true)
          // the pose it showed last, when the drawing saw it die or land
          const l = data.identity === undefined ? -1 : takeLeaver(data.identity)
          let was: pure.MixablePose | null = null
          let mix: pure.MixablePose | null = null
          if (l >= 0) {
            was = takePose(kind.skeleton)
            copyPose(leaver.pose[l]!, was)
            mix = takePose(kind.skeleton)
            // killed in the step that stood it up: the pose is from where it rose, the ledger from where it stood
            if (leaver.clip[l] === RISE_CLIP && data.balance !== BALANCE.GETTING_UP) {
              place.y = groundAt ? groundAt(place.x, place.z) : 0
              place.yaw = data.yaw
              seenFrom(kind.skeleton, was, leaverAt[l]!, place)
            }
          }
          const n = sideOf(data)
          // one that died getting up goes on from there: the pose the drawing showed, else its get-up at that second (what the ledger says is enough to choose where it ends)
          const rise = data.balance === BALANCE.GETTING_UP ? kind.rises[n]! : null
          const rising = rise && frameAt(rise, data.balanceSeconds ?? 0)
          if (rising && !was) {
            was = takePose(kind.skeleton)
            copyPose(rising, was)
            mix = takePose(kind.skeleton)
          }
          // it falls the way it faces: the lying pose turned to its heading, or it would spin on the floor to the clip's
          const rest = rising && takePose(kind.skeleton)
          if (rest) pure.facePose(kind.skeleton, restOf(kind, rising), rising, rest)
          held = { body, kind: k, seen: frameNo, side: n, pace: 1 + CORPSE_PACE_SPREAD * (2 * unit(corpseIdentityOf(data), 0, SALT.PACE) - 1), start: corpseStartOf(fallOf(kind, n), data), rest, from: was, mixed: mix, jerked: data.flinch ? takePose(kind.skeleton) : null, load: -1, last: null, x: data.x, z: data.z }
          corpseBodies.set(entry.id, held)
        } else held.seen = frameNo
        drawn++
        const fall = fallOf(kind, held.side)
        // the fall from where the body was when it died, at the corpse's pace; the body goes on from where it died at the speed it had, then slides to a stop where the crowd says it lies
        const t = held.start + entry.age * held.pace
        const sample = held.rest ?? frameAt(fall, t)
        // past the fall, the slide and the fade the pose holds: its bones are written again only when it is new, still falling, sliding or sinking
        if (held.last === sample && entry.sink === 0 && t >= fall.duration && held.x === data.x && held.z === data.z) continue
        held.x = place.x
        held.z = place.z
        place.y = (groundAt ? groundAt(place.x, place.z) : 0) - entry.sink * CORPSE_SINK_DEPTH
        place.yaw = data.yaw
        let pose = sample
        if (held.rest) {
          if (!goLimp(kind.skeleton, held.from!, held.rest, entry.age, held.mixed!)) pose = held.mixed!
        } else if (held.from && held.mixed && entry.age < fadeSecondsOf(true)) {
          fadeInto(kind.skeleton, held.from, pose, entry.age, true, held.mixed)
          pose = held.mixed
        }
        if (held.jerked && data.flinch && entry.age < pure.FLINCH_SECONDS) {
          const carried = pure.flinchLoadOf(kind.skeleton, pose)
          held.load = held.load < 0 ? carried : held.load + (carried - held.load) * (1 - Math.exp(-dt / LOAD_SECONDS))
          pure.flinchPose(kind.skeleton, pose, data.flinch, 0, entry.age, held.jerked, held.load)
          pose = held.jerked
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
    drawDistance,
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
      return bodies[i] ? (isJerked[i] ? jerked[i]! : shown[i]!) : null
    },
    civilianPoseOf(civilian) {
      return civilianBodies.get(civilian)?.pose ?? null
    },
    flightPoseOf(slot) {
      return flights[slot]?.shown ?? null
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
      jerked.fill(null)
      leaver.pose.fill(null)
      spare.length = 0
      flights.length = 0
      corpseBodies.clear()
      civilianBodies.clear()
    },
  }
}
