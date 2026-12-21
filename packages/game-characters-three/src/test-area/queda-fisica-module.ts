import { BRACE_KINDS, createActiveFall, createCharacters, createClipFall, GET_UP_CLIPS, getUpStartsOf, placeTurned, skeleton as pure, skinning } from '@adatechnology/game-characters'
import type { ActiveFall, BraceKind, ClipFall, FallMetrics, FallState, SweepFrom } from '@adatechnology/game-characters'
import { DEFAULT_BLAST_IMPULSE, knockOf } from '@adatechnology/game-contracts'
import type { BlastSource, Knock, ModuleArea, ModuleControl, ModuleHost, ModuleMetric, TestableModule } from '@adatechnology/game-contracts'
import { isPhysicsServices, KIT_RAGDOLL_SOLVER } from '@adatechnology/game-physics'
import type { BodyId, Quat, QueryFilter, ShapeDesc } from '@adatechnology/game-physics'

import { createMannequin } from '../mannequin'
import { createMannequinCrowd } from '../mannequin-gpu'
import type { CrowdBody, CrowdLook, MannequinCrowd } from '../mannequin-gpu'
import { createOffFrame } from './off-frame'
import { createQuedaFisicaHud } from './queda-fisica-hud'
import type { Mannequin } from '../mannequin'
import type { THREE_NS, Three } from '../three'

/**
 * The physical-fall prototype (`poc/queda-fisica`, page `?queda=fisica`): adult mannequins on the room's floor, drawn from active ragdolls in the room's physics (`createActiveFall` of
 * game-characters, over the room's Jolt world and its fixed step). Shoves (with the forward ways of breaking a fall), blasts that throw, sweeps, a faint, a blow to the stomach, a body that tries to
 * get up and dies, and a blast in a crowd of walkers and runners. Only the `physicsN` bodies nearest the camera (in the crowd: the ones the blast hits hardest) become dolls; the rest fall by
 * their ground clips (`fallOf`, `createClipFall`). Measurement, not product: the room's other areas do not see it.
 */
export const QUEDA_FISICA_AREA_ID = 'queda_fisica_area'

/** One person of the crowd after a blast: how far it stood from the charge, how far it went, and what became of it. */
export type CrowdOutcome = { readonly distance: number; readonly moved: number; readonly speed: number; readonly physics: boolean; readonly fate: 'walks' | 'scared' | 'clip' | 'up' | 'out' | 'dead'; readonly takeoverDeg: number; readonly peakHeight: number }

export type QuedaFisicaApi = {
  /** The room's physics is there, the get-up clips are solved (off the frame) and the bodies stand. */
  readonly ready: boolean
  /** Every build of the crowd has its clips solved (off the frame): its blast can make dolls and clip falls. */
  readonly crowdReady: boolean
  /** The first body's fall (the checks read this one). */
  readonly state: FallState | 'none'
  readonly metrics: FallMetrics | null
  /** Seconds since the last hit (the room's fixed steps). */
  readonly time: number
  /** How many bodies stand in the area (1, 4, 8 or 16; the crowd's count in the crowd). */
  readonly bodies: number
  /** The numbers on the bench for the last 2 s of the room's frame clock. */
  readonly stats: QuedaFisicaStats
  /** The crowd blast's numbers: the peak (the 2 s after it) and each person's outcome. */
  readonly crowd: { readonly peak: QuedaFisicaStats | null; readonly people: readonly CrowdOutcome[] }
  /** Every body's metrics (the ones in the physics), for the tables. */
  readonly allMetrics: readonly (FallMetrics | null)[]
  /** Where every body's pelvis is drawn now (x, y, z), and the first body's wrists' height (m): the checks of a hit that keeps the bodies where they are, and of an arm left in the air. */
  readonly pelvises: readonly (readonly [number, number, number])[]
  readonly wrists: readonly [number, number]
  /** How many standing or walking bodies are inside the room's furniture now (the same check that places them: 0 always). */
  readonly inFurniture: number
  /** Whether a standing body at (x, z) would be inside the room's furniture. */
  furnitureAt(x: number, z: number): boolean
  /** Stands the first body at (x, z) facing `heading` (radians about +y), its fall taken out: a fall against a piece of furniture. */
  place(at: readonly [number, number], heading: number): void
  /** Whether the last blast's explosion was drawn (the host's effects played it). */
  readonly blastShown: boolean
  /** Puts the bodies back standing where they were made. */
  reset(): void
  /** Changes how many bodies stand (1, 4, 8 or 16): the ones that leave go out of the physics world and the scene. */
  setBodies(count: number): void
  /** How many bodies at most are dolls (the nearest the camera); the others fall by clip. */
  setPhysicsN(count: number): void
  /** A shove of `impulse` N s toward `direction` (x, z) at the chest of every body; `conscious` false: limp; `brace` forces the way of breaking a forward fall. */
  push(direction: readonly [number, number], impulse?: number, conscious?: boolean, brace?: BraceKind | 'auto'): void
  /** A blast `distance` metres away along `from` (x, z) of `tnt` kg, at each body. */
  blast(from: readonly [number, number], distance?: number, tnt?: number, conscious?: boolean): boolean
  sweep(from: SweepFrom, conscious?: boolean): void
  faint(): void
  winded(): void
  riseAndDie(): void
  /** The crowd scenario: made (or made again), and its blast at the centre with the bench's charge. */
  crowdReset(): void
  crowdBlast(tnt?: number): void
}

/** What the bench shows, over the last 2 s: the physics step of the frame (ms, mean and 95th percentile), the frame (ms), the frames per second, the bodies in the ragdoll and by clip. */
export type QuedaFisicaStats = { readonly physicsMean: number; readonly physicsP95: number; readonly frameMs: number; readonly fps: number; readonly active: number; readonly clip: number; readonly bodies: number }

export type QuedaFisicaModule = TestableModule & { readonly quedaFisica: QuedaFisicaApi }

const SHOVE_IMPULSE = 160
/** A light shove: under `BRACE_RULE.kneesBelow` (about 1.2 m/s for 70 kg) the knees go first. */
const SHOVE_LIGHT = 70
const BLAST_DISTANCE = 2.5
const BLAST_TNT = 2
const BLAST_HEIGHT = 0.3
const BLAST_RADIUS = 30
/** The explosion drawn (game-vfx's catalogue, the room's C4) and its charge in kg of TNT (game-weapons' `c4`): the bench's charge grows it by the cube root. */
const BLAST_EFFECT = 'c4'
const BLAST_EFFECT_TNT = 0.76
export const BODY_COUNTS: readonly number[] = [1, 4, 8, 16]
const TNT_CHOICES: readonly number[] = [0.5, 2, 8]
const DISTANCE_CHOICES: readonly number[] = [1, 2.5, 5]
/** The bodies that are dolls at most by default: the rest fall by clip. */
const PHYSICS_N = 8
/** Above this many dolls the solver takes the light passes (6 and 2: the same quality in RELATORIO.md, half the cost). */
const LIGHT_ABOVE = 4
const LIGHT_SOLVER = { velocity: 6, position: 2 } as const
/** The window of the numbers on the bench (seconds of the frame clock). */
const WINDOW = 2
const WINDOW_SLOTS = 1024
/** How often the numbers on the screen are written (seconds of the frame clock). */
const HUD_EVERY = 0.25
const GRID_COLUMNS = 4
const SPACING_X = 1.8
const SPACING_Z = 3.2
/** The shove directions (x, z) seen from the body, which faces +z: from the front it falls toward -z. */
const FROM_FRONT: readonly [number, number] = [0, -1]
const FROM_BEHIND: readonly [number, number] = [0, 1]
const FROM_LEFT: readonly [number, number] = [-1, 0]
const FROM_RIGHT: readonly [number, number] = [1, 0]

/** The crowd: how many, the square they walk in (half side, m), the share that runs, and the walk's and the run's speeds (m/s: a stride of about 1.5 m in the walk's 1.1 s cycle, 2.4 m in the run's 0.7 s). */
const CROWD = { count: 24, half: 7, runners: 0.3, walk: 1.4, run: 3.4 } as const
/** The furniture a body must not stand, walk or slide into: the room's fixed and loose scenery. */
const FURNITURE = { layers: ['static', 'prop'] } as const satisfies QueryFilter
/** A standing adult for the furniture check: 20 cm over the floor to 1.8 m. */
const STANDING = { kind: 'capsule', halfHeight: 0.55, radius: 0.25 } as const satisfies ShapeDesc
/** The walker's look ahead is wider (40 cm): one passing a corner at a slant keeps its shoulder off it. */
const PASSING = { kind: 'capsule', halfHeight: 0.55, radius: 0.4 } as const satisfies ShapeDesc
const UPRIGHT: Quat = [0, 0, 0, 1]
/** A walker looks ahead this often (s), and turns by the first of these (rad) that is free. */
const LOOK_EVERY = 0.12
const TURNS = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI]
/** The crowd's bodies: four builds (`bodyMeasuresOf`), every person one of them. */
const PROFILES = [
  { stature: 1.58, sex: 'female', age: 34 },
  { stature: 1.68, sex: 'female', age: 52 },
  { stature: 1.76, sex: 'male', age: 27 },
  { stature: 1.9, sex: 'male', age: 41 },
] as const
/** The charge's lethal radius (m) per cube root of kg of TNT: inside it the damage model takes the blast whole (`Hit.lethalRadius`). Declared for the page. */
const LETHAL_PER_CBRT = 1.2
/** Two dolls closer than this (m) at the blast would start inside each other. */
const CROWD_GAP = 0.6
/** Seconds of stun over which a thrown body is out (it does not get up). */
const OUT_STUN = 2.5

const KEYS = {
  ArrowUp: 'front',
  ArrowDown: 'behind',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'blast',
  Digit0: 'limp',
  Digit1: 'bodies1',
  Digit2: 'bodies4',
  Digit3: 'bodies8',
  Digit4: 'bodies16',
  Digit5: 'sweepBehind',
  Digit6: 'sweepLeft',
  Digit7: 'sweepRight',
  Digit8: 'faint',
  Digit9: 'winded',
  Minus: 'riseDie',
  Equal: 'crowdBlast',
  Backspace: 'crowdReset',
} as const
type Act = (typeof KEYS)[keyof typeof KEYS]

/** The room's F1 help for this page, one line (`room.addKeyHelp`). */
export const quedaFisicaHelp = (locale: string): string =>
  locale === 'en'
    ? 'Physical fall: arrows: shove (front, behind, sides; the way of breaking a forward fall on the bench) · Enter: blast (charge and distance on the bench) · 0: conscious / limp · 1 2 3 4: 1, 4, 8, 16 bodies · 5 6 7: sweep from behind, left, right · 8: faint · 9: winded (blow to the stomach) · -: tries to get up and dies · =: blast in the crowd · Backspace: the crowd again · the bench shows the physics ms, the frame, and the bodies in physics and by clip'
    : 'Queda física: setas: empurrão (frente, trás, lados; o jeito de amortecer a queda de frente na bancada) · Enter: explosão (carga e distância na bancada) · 0: consciente / mole · 1 2 3 4: 1, 4, 8, 16 corpos · 5 6 7: rasteira por trás, da esquerda, da direita · 8: desmaio · 9: golpe no estômago · -: tenta levantar e morre · =: explosão na multidão · Backspace: a multidão de novo · a bancada mostra o ms da física, o quadro e os corpos em física e por clipe'

/** One body of the area: where it stands and faces, its skeleton, its fall (a doll, or a clip), and the mannequin that draws it. Crowd bodies walk until the blast. */
type Body = {
  at: [number, number]
  heading: number
  readonly profile: number
  fall: ActiveFall | null
  clip: ClipFall | null
  readonly mannequin: Mannequin
  /** Its row in the GPU bodies once its kind is baked (the rich mannequin is hidden then); null before, or when the GPU bodies cannot draw. */
  gpu: CrowdBody | null
  readonly posed: pure.PosedSkeleton
  readonly before: pure.PosedSkeleton
  /** Crowd only: m/s along its heading, its gait's clock, and after the blast its outcome. */
  speed: number
  gait: number
  scared: boolean
  outcome: { distance: number; speed: number; fate: CrowdOutcome['fate']; from: [number, number] } | null
  alive: boolean
  /** Checked against the room's furniture since it was last put somewhere (`settle`); and, walking, seconds to its next look ahead. */
  placed: boolean
  look: number
}

/** The place of body `index` of `count`: a grid of four columns toward -x and rows along z, the first at the origin. */
const placeOf = (index: number, count: number): [number, number] => {
  const rows = Math.ceil(count / GRID_COLUMNS)
  return [-(index % GRID_COLUMNS) * SPACING_X, (Math.floor(index / GRID_COLUMNS) - (rows - 1) / 2) * SPACING_Z]
}

/** The camera that sees the whole grid of `count` bodies. */
const viewOf = (count: number): { readonly eye: [number, number, number]; readonly target: [number, number, number] } => {
  if (count === 1) return { eye: [4.5, 1.6, 0.5], target: [0, 0.7, 0] }
  const columns = Math.min(count, GRID_COLUMNS)
  const rows = Math.ceil(count / GRID_COLUMNS)
  const span = Math.max((columns - 1) * SPACING_X, (rows - 1) * SPACING_Z) + 4
  const centre = -((columns - 1) * SPACING_X) / 2
  return { eye: [centre + 3 + span * 0.8, 1.8 + span * 0.45, 0.5], target: [centre, 0.5, 0] }
}
const CROWD_VIEW = { eye: [14, 11, 14] as [number, number, number], target: [0, 0, 0] as [number, number, number] }

/** A ring of (time, value) samples: the mean and the 95th percentile of what is in the last `WINDOW` seconds. */
const createWindow = () => {
  const times = new Float64Array(WINDOW_SLOTS)
  const values = new Float64Array(WINDOW_SLOTS)
  let next = 0
  let count = 0
  return {
    add(time: number, value: number): void {
      times[next] = time
      values[next] = value
      next = (next + 1) % WINDOW_SLOTS
      count = Math.min(count + 1, WINDOW_SLOTS)
    },
    clear(): void {
      next = 0
      count = 0
    },
    /** Mean, p95 and how many samples in the window ending at `now`. */
    read(now: number): { readonly mean: number; readonly p95: number; readonly samples: number } {
      const inside: number[] = []
      for (let i = 0; i < count; i++) if (now - times[i]! <= WINDOW) inside.push(values[i]!)
      if (inside.length === 0) return { mean: 0, p95: 0, samples: 0 }
      inside.sort((a, b) => a - b)
      return { mean: inside.reduce((sum, v) => sum + v, 0) / inside.length, p95: inside[Math.min(inside.length - 1, Math.ceil(inside.length * 0.95) - 1)]!, samples: inside.length }
    },
  }
}

const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const createQuedaFisicaModule = (options: { readonly locale?: string } = {}): QuedaFisicaModule => {
  const en = options.locale === 'en'
  const skeletons = [pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 })), ...PROFILES.map((p) => pure.buildSkeleton(pure.bodyMeasuresOf(p)))]
  const walkSource = pure.DEMO_SEQUENCES.find((s) => s.id === 'walk')
  const runSource = pure.DEMO_SEQUENCES.find((s) => s.id === 'run')
  const gaits = skeletons.map((skeleton) => ({ walk: walkSource ? pure.compileSequence(skeleton, walkSource) : null, run: runSource ? pure.compileSequence(skeleton, runSource) : null }))
  const gaitPose = skeletons.map((skeleton) => pure.createPose(skeleton))
  const gaitLocal = skeletons.map((skeleton) => pure.createPosedSkeleton(skeleton))
  let host: ModuleHost | null = null
  /** The get-up starts per skeleton, built once its four get-up clips are solved (off the frame: `groundKeysKind` through the coordinator, §14). */
  const starts: (ReturnType<typeof getUpStartsOf> | null)[] = skeletons.map(() => null)
  let offFrame: ReturnType<typeof createOffFrame> | null = null
  let drawn: MannequinCrowd | null = null
  let stopPhase: (() => void) | null = null
  let bodies: Body[] = []
  /** The bodies a furniture query finds (cleared by each query). */
  const found: BodyId[] = []
  let wanted = 1
  let scenario: 'grid' | 'crowd' = 'grid'
  let conscious = true
  let brace: BraceKind | 'auto' = 'auto'
  let shove = SHOVE_IMPULSE
  let tnt = BLAST_TNT
  let distance = BLAST_DISTANCE
  let physicsN = PHYSICS_N
  let lightAuto = true
  let time = 0
  let seed = 1
  let crowdAt = -1
  /** A crowd blast asked before the crowd's clips were solved: its charge, fired when they are (-1: none). */
  let pendingBlast = -1
  /** Whether the last blast's explosion played (the host's effects took it). */
  let shown = false
  let peak: QuedaFisicaStats | null = null
  /** The frame clock: the sum of the frames' seconds the host gives `onFrame`. */
  let clock = 0
  /** The last frame's seconds: the walkers' two last poses are this far apart (the doll takes their speed from them). */
  let frameDt = 1 / 60
  const hud = createQuedaFisicaHud()
  let hudAt = 0
  const physicsWindow = createWindow()
  const frameWindow = createWindow()
  const characters = createCharacters()

  /** The GPU bodies' look of a build: its gaits fit the weights of the bake (the falls are near enough the clips the rich mannequin is fit to). */
  const lookOf = (profile: number): CrowdLook => ({ extra: [gaits[profile]!.walk, gaits[profile]!.run].filter((g): g is pure.CompiledSequence => g !== null) })

  const ask = (): void => {
    const lent = host
    if (!lent || offFrame) return
    offFrame = createOffFrame(() => lent.workers, 'queda-fisica')
    // the bodies drawn on the GPU (game-characters-three's mannequin crowd: one draw per kind, the bones in a texture): the rich mannequin skins its trunk, neck and anatomy on the
    // main thread, about 1 ms a body a frame (16 bodies: 15 to 24 ms, the lag of round 4). Each kind bakes off the frame; until then, or without WebGL2, the rich one draws
    const solver = offFrame
    drawn = createMannequinCrowd(lent.THREE as Three, () => (host?.scene as THREE_NS.Object3D | undefined) ?? null, { solve: (kind, input, here, wanted, apply, settled) => solver.solve(kind, input, here, wanted, apply, settled) })
    skeletons.forEach((skeleton, profile) => void drawn!.warm(skeleton, lookOf(profile)))
    const clips = [...new Set([...GET_UP_CLIPS.map((c) => c.id), ...pure.fallClipIdsOf('knockout'), ...pure.fallClipIdsOf('shove'), ...pure.fallClipIdsOf('sweep')])]
    skeletons.forEach((skeleton) => {
      for (const clip of clips) {
        if (pure.ground.groundKeysReady(skeleton, clip)) continue
        offFrame!.solve(
          pure.groundKeysKind,
          { measures: skeleton.measures, clip },
          () => ({ clip, keys: pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === clip)!.keys }),
          () => host !== null,
          (out) => pure.ground.seedGroundKeys(skeleton, out.clip, out.keys),
          () => undefined,
        )
      }
    })
  }

  /** The get-up starts of skeleton `p`, once its get-up clips are there (built then, off the hit). */
  const startsOf = (p: number): ReturnType<typeof getUpStartsOf> | null => {
    const skeleton = skeletons[p]!
    if (!starts[p] && GET_UP_CLIPS.every((c) => pure.ground.groundKeysReady(skeleton, c.id))) starts[p] = getUpStartsOf(skeleton)
    return starts[p] ?? null
  }

  const makeBody = (profile: number, at: [number, number], heading: number): Body => {
    const lent = host!
    const THREE = lent.THREE as Three
    const skeleton = skeletons[profile]!
    const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto' })
    ;(lent.scene as THREE_NS.Object3D).add(mannequin.root)
    const body: Body = { at, heading, profile, fall: null, clip: null, mannequin, gpu: null, posed: pure.createPosedSkeleton(skeleton), before: pure.createPosedSkeleton(skeleton), speed: 0, gait: 0, scared: false, outcome: null, alive: true, placed: false, look: 0 }
    standPose(body, body.posed)
    body.before.position.set(body.posed.position)
    body.before.orientation.set(body.posed.orientation)
    return body
  }

  const standPose = (body: Body, out: pure.PosedSkeleton): void => {
    const skeleton = skeletons[body.profile]!
    const local = gaitLocal[body.profile]!
    const pose = gaitPose[body.profile]!
    const gait = body.speed > 2 ? gaits[body.profile]!.run : body.speed > 0 ? gaits[body.profile]!.walk : null
    if (gait) pure.samplePose(gait, body.gait % gait.sequence.keys[gait.sequence.keys.length - 1]!.t, pose)
    else pose.fill(0)
    pure.poseSkeleton(skeleton, pose, local, true)
    placeTurned(local, skeleton.count, body.heading, [0, 0, 0], body.at, out)
  }

  const disposeBodies = (): void => {
    for (const body of bodies) {
      body.fall?.dispose()
      // the mannequin's dispose takes it out of the scene and releases it (`discardObject3D`)
      body.mannequin.dispose()
      if (body.gpu) drawn?.remove(body.gpu)
    }
    bodies = []
  }

  const makeGrid = (): void => {
    if (!host) return
    for (let i = bodies.length; i < wanted; i++) {
      const body = makeBody(0, placeOf(i, wanted), 0)
      bodies.push(body)
      settle(body)
    }
  }

  const makeCrowd = (): void => {
    if (!host) return
    disposeBodies()
    const draw = mulberry32(++seed * 7919)
    for (let i = 0; i < CROWD.count; i++) {
      const body = makeBody(i % PROFILES.length + 1, [(draw() * 2 - 1) * CROWD.half, (draw() * 2 - 1) * CROWD.half], draw() * Math.PI * 2)
      body.speed = draw() < CROWD.runners ? CROWD.run : CROWD.walk
      body.gait = draw() * 2
      bodies.push(body)
      settle(body)
    }
  }

  const solverFor = (dolls: number): { readonly velocity: number; readonly position: number } => (lightAuto && dolls > LIGHT_ABOVE ? LIGHT_SOLVER : KIT_RAGDOLL_SOLVER)

  /** The room's physics loop, once it is there. */
  const ensure = (): boolean => {
    const services = host?.physics
    if (!isPhysicsServices(services)) return false
    ask()
    if (!stopPhase) {
      const stopSteps = services.loop.add(
        {
          beforeStep: (h) => {
            time += h
            for (const body of bodies) {
              if (body.fall) body.fall.beforeStep(h)
              else if (body.clip) {
                body.clip.beforeStep(h)
                body.at[0] = body.clip.at[0]!
                body.at[1] = body.clip.at[1]!
              } else {
                if (!body.placed) settle(body)
                if (body.speed > 0) walk(body, h)
              }
            }
          },
        },
        'actors',
      )
      // the world's steps of this frame (the ragdolls are all that moves in the area), by the loop's own timer; a frame with no step has no cost to read
      const stopSample = services.loop.add(
        {
          afterSteps: (_dt, frame) => {
            if (frame.steps > 0) physicsWindow.add(clock, frame.stepMs)
          },
        },
        'rules',
      )
      stopPhase = () => {
        stopSteps()
        stopSample()
      }
    }
    return true
  }

  /**
   * Whether a standing adult at (x, z) would be inside the room's furniture or walls: a capsule from 20 cm over the floor to 1.8 m, asked of the room's own physics
   * (`overlapShape`, layers static and prop: the scenery's bodies, the same world the dolls fall in). The floor is under it, so it is never counted.
   */
  const standingBlocked = (x: number, z: number, shape: ShapeDesc = STANDING): boolean => {
    const services = host?.physics
    if (!isPhysicsServices(services)) return false
    return services.world.overlapShape(shape, [x, 1, z], UPRIGHT, found, FURNITURE) > 0
  }

  /** Whether a body down or flying (by clip) at (x, z) would be inside furniture: a sphere at the height of a lying or tumbling trunk. */
  const lyingBlocked = (x: number, z: number): boolean => {
    const services = host?.physics
    if (!isPhysicsServices(services)) return false
    return services.world.overlapSphere([x, 0.45, z], 0.3, found, FURNITURE) > 0
  }

  /** A standing body put somewhere (a grid place, a crowd spawn) moves to the nearest free spot when that is inside furniture or on another body: rings of 30 cm out to 4 m. */
  const settle = (body: Body): void => {
    // with no physics yet it waits for the first step that has it
    if (!isPhysicsServices(host?.physics)) return
    body.placed = true
    const clear = (x: number, z: number): boolean => !standingBlocked(x, z) && bodies.every((other) => other === body || Math.hypot(other.at[0] - x, other.at[1] - z) > 0.6)
    const [x0, z0] = body.at
    if (!standingBlocked(x0, z0)) return
    for (let r = 0.3; r <= 4; r += 0.3) {
      const steps = Math.ceil((2 * Math.PI * r) / 0.3)
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2
        const x = x0 + Math.cos(a) * r
        const z = z0 + Math.sin(a) * r
        if (clear(x, z)) {
          body.at = [x, z]
          return
        }
      }
    }
  }

  /** A walker one step on: along its heading, turning back at the edge of the square; a scared one runs away from the blast. Furniture ahead turns it aside, or stops it. */
  const walk = (body: Body, h: number): void => {
    body.gait += h
    body.look -= h
    if (body.look <= 0) {
      body.look = LOOK_EVERY
      const ahead = 0.35 + body.speed * LOOK_EVERY
      const way = TURNS.find((turn) => !standingBlocked(body.at[0] + Math.sin(body.heading + turn) * ahead, body.at[1] + Math.cos(body.heading + turn) * ahead, PASSING))
      if (way === undefined) return
      body.heading += way
    }
    body.at[0] += Math.sin(body.heading) * body.speed * h
    body.at[1] += Math.cos(body.heading) * body.speed * h
    if (Math.abs(body.at[0]) > CROWD.half + 3 || Math.abs(body.at[1]) > CROWD.half + 3) body.heading = Math.atan2(-body.at[0], -body.at[1])
  }

  const camera = (): [number, number, number] => {
    const cam = host?.camera as THREE_NS.Camera | undefined
    return cam?.position ? [cam.position.x, cam.position.y, cam.position.z] : [0, 0, 0]
  }

  /** The bodies that become dolls for a hit on all of them: the `physicsN` nearest the camera. */
  const nearest = (): Set<Body> => {
    const [cx, , cz] = camera()
    return new Set([...bodies].sort((a, b) => Math.hypot(a.at[0] - cx, a.at[1] - cz) - Math.hypot(b.at[0] - cx, b.at[1] - cz)).slice(0, physicsN))
  }

  /** Takes every fall out (the dolls leave the physics world) and stands the bodies again. */
  const reset = (): void => {
    for (const body of bodies) {
      body.fall?.dispose()
      body.fall = null
      body.clip = null
    }
    time = 0
    ensure()
  }

  /** A doll for `body`, or null when its get-up clips are not solved yet. In the crowd it starts where the body is now, in its pose and at its speed (a walker, or a body already down). */
  const dollFor = (body: Body, dolls: number): ActiveFall | null => {
    const services = host?.physics
    const s = startsOf(body.profile)
    if (!isPhysicsServices(services) || !s) return null
    const from = scenario === 'crowd' ? { posed: body.posed, before: body.before, dt: frameDt } : undefined
    return createActiveFall({ world: services.world, skeleton: skeletons[body.profile]!, at: body.at, heading: body.heading, starts: s, seed: ++seed, solverSteps: solverFor(dolls), alive: () => body.alive, ...(from ? { from } : {}) })
  }

  /** In the crowd, a body down by clip stays as it lies when another hit comes (a new clip would stand it up first). */
  const lyingByClip = (body: Body): boolean => scenario === 'crowd' && body.clip !== null && body.clip.state !== 'standing'

  /** `body` falls by clip (`fallOf`, in its own frame), carried by `knock` when a blast threw it. False when its clips are not there yet. */
  const clipFor = (body: Body, way: readonly [number, number], cause: pure.FallRequest['cause'], knock?: Knock, stays = false): boolean => {
    const skeleton = skeletons[body.profile]!
    if (!pure.fallReady(skeleton, cause)) return false
    const c = Math.cos(body.heading)
    const s = Math.sin(body.heading)
    const n = Math.hypot(way[0], way[1]) || 1
    const plan = pure.fallOf(skeleton, { direction: [(c * way[0] - s * way[1]) / n, (s * way[0] + c * way[1]) / n], cause, energy: 1 })
    if (!plan) return false
    body.clip = createClipFall({ skeleton, at: body.at, heading: body.heading, plan, ...(knock ? { knock } : {}), stays, blocked: lyingBlocked })
    return true
  }

  /** Every body of the grid takes the hit: the nearest `physicsN` as dolls (`hit`), the rest by clip (`way`, `cause`). */
  const hitAll = (hit: (fall: ActiveFall, body: Body) => void, way: (body: Body) => readonly [number, number], cause: pure.FallRequest['cause'], stays = false): void => {
    // in the crowd the bodies are hit where they are: the dolls and the walkers go on from their pose, the ones lying by clip stay (only the grid stands everyone up again)
    const kept = new Set(bodies.filter(lyingByClip))
    if (scenario === 'crowd') {
      for (const body of bodies) {
        if (kept.has(body)) continue
        body.fall?.dispose()
        body.fall = null
        body.clip = null
      }
      time = 0
      ensure()
    } else reset()
    const dolls = nearest()
    for (const body of bodies) {
      if (kept.has(body)) continue
      // a body put somewhere this frame is out of the furniture before it falls
      if (!body.placed) settle(body)
      if (dolls.has(body)) {
        body.fall = dollFor(body, dolls.size)
        if (body.fall) hit(body.fall, body)
      } else clipFor(body, way(body), cause, undefined, stays)
    }
  }

  const setBodies = (count: number): void => {
    if (scenario === 'crowd') {
      disposeBodies()
      scenario = 'grid'
    }
    wanted = BODY_COUNTS.includes(count) ? count : 1
    // the places depend on the count (the rows are centred): every fall is made again at its place; the mannequins that stay are kept, the ones that leave are released
    for (const body of bodies) {
      body.fall?.dispose()
      body.fall = null
      body.clip = null
    }
    for (const body of bodies.splice(wanted)) {
      body.mannequin.dispose()
      if (body.gpu) drawn?.remove(body.gpu)
    }
    bodies.forEach((body, i) => {
      body.at = placeOf(i, wanted)
      body.placed = false
    })
    for (const body of bodies) settle(body)
    makeGrid()
    physicsWindow.clear()
    time = 0
    ensure()
    host?.bench?.patch('bodies', { value: String(wanted) })
    const view = viewOf(wanted)
    host?.bench?.look(view.eye, view.target)
  }

  const stats = (): QuedaFisicaStats => {
    const physics = physicsWindow.read(clock)
    const frames = frameWindow.read(clock)
    const active = bodies.filter((body) => body.fall?.doll).length
    const clip = bodies.filter((body) => body.clip && body.clip.state !== 'standing').length
    return { physicsMean: physics.mean, physicsP95: physics.p95, frameMs: frames.mean * 1000, fps: frames.mean > 0 ? 1 / frames.mean : 0, active, clip, bodies: bodies.length }
  }

  const pushAll = (direction: readonly [number, number], impulse: number, limp: boolean, way: BraceKind | 'auto' = brace): void => {
    const length = Math.hypot(direction[0], direction[1]) || 1
    hitAll((fall) => fall.push([(direction[0] / length) * impulse, 0, (direction[1] / length) * impulse], !limp, way), () => direction, limp ? 'knockout' : 'shove')
  }

  /**
   * The blast seen: the host's explosion (game-vfx, `EffectSink.play`, the same the room's charges play) of a C4 charge grown to `charge` kg of TNT by the cube root
   * (Hopkinson), at `point`. False when the host has no effects or did not play it (unknown id, the layer off, the area's cap).
   */
  const showBlast = (point: readonly [number, number, number], charge: number): boolean => {
    const effects = host?.effects
    if (!effects) return false
    shown = effects.play({ effect: BLAST_EFFECT, point: [point[0], point[1], point[2]], scale: Math.cbrt(charge / BLAST_EFFECT_TNT), seed: ++seed }) !== null
    return shown
  }

  const blastAll = (from: readonly [number, number], at: number, charge: number, awake = conscious): boolean => {
    const length = Math.hypot(from[0], from[1]) || 1
    let hit = false
    const sourceOf = (body: Body): BlastSource => ({ point: [body.at[0] + (from[0] / length) * at, BLAST_HEIGHT, body.at[1] + (from[1] / length) * at], energy: 0, tnt: charge, radius: BLAST_RADIUS })
    // each body takes its blast at the same distance (the bench's), so the grid's are one per body; one explosion is drawn, where they are on average
    const centre = bodies.reduce((sum, body) => [sum[0] + body.at[0] / bodies.length, sum[1] + body.at[1] / bodies.length], [0, 0])
    if (bodies.length > 0) showBlast([centre[0] + (from[0] / length) * at, BLAST_HEIGHT, centre[1] + (from[1] / length) * at], charge)
    hitAll(
      (fall, body) => {
        hit = fall.blast(sourceOf(body), { conscious: awake }) || hit
      },
      () => [-from[0], -from[1]],
      'knockout',
    )
    // the bodies by clip slide as the kit moves a knocked body
    for (const body of bodies) {
      if (!body.clip) continue
      const knock = knockOf(sourceOf(body), [body.at[0], 0, body.at[1]], skeletons[body.profile]!.measures.mass)
      if (knock) clipFor(body, [-from[0], -from[1]], 'knockout', knock)
    }
    return hit
  }

  const sweepAll = (from: SweepFrom, awake = conscious): void => {
    // the body falls the way opposite to its feet: from behind it goes on its back (-z), from the left to its left (+x)
    hitAll((fall) => fall.sweep(from, awake), () => (from === 'behind' ? [0, -1] : from === 'left' ? [1, 0] : [-1, 0]), 'sweep')
  }

  /** The crowd's blast at the centre of the square with the bench's charge: the hardest-hit `physicsN` become dolls from their walking pose and speed, the others fall by clip or run. */
  const crowdBlast = (charge = tnt): void => {
    if (scenario !== 'crowd') return
    const services = host?.physics
    // the crowd's clips are solved off the frame: a blast asked before they are there waits for them (it did nothing at all before)
    if (!isPhysicsServices(services) || !api.crowdReady) {
      pendingBlast = charge
      return
    }
    pendingBlast = -1
    const source: BlastSource = { point: [0, BLAST_HEIGHT, 0], energy: 0, tnt: charge, radius: BLAST_RADIUS, lethalRadius: LETHAL_PER_CBRT * Math.cbrt(charge) }
    showBlast(source.point, charge)
    const energy = charge / DEFAULT_BLAST_IMPULSE.tntPerJoule
    // every body where it is now: a second blast throws again the ones already down in physics (a body lying by clip stays as it lies)
    const knocks = bodies.map((body) => ({ body, knock: lyingByClip(body) ? undefined : knockOf(source, [body.at[0], 0, body.at[1]], skeletons[body.profile]!.measures.mass) }))
    const hardest = new Set(
      knocks
        .filter((k) => k.knock?.down)
        .sort((a, b) => Math.hypot(...b.knock!.velocity) - Math.hypot(...a.knock!.velocity))
        .slice(0, physicsN)
        .map((k) => k.body),
    )
    for (const { body, knock } of knocks) {
      if (lyingByClip(body)) continue
      const from: [number, number] = [body.at[0], body.at[1]]
      const d = Math.hypot(body.at[0], body.at[1])
      // the damage model takes the blast (`segmentBlast` through the person's `hit`): a body it kills stays down
      const person = characters.create({ seed: ++seed, kind: 'person' })
      const c = Math.cos(body.heading)
      const s = Math.sin(body.heading)
      const lx = -body.at[0]
      const lz = -body.at[1]
      person.hit({ type: 'explosive', point: [c * lx - s * lz, BLAST_HEIGHT, s * lx + c * lz], space: 'local', energy, tnt: charge, radius: BLAST_RADIUS, lethalRadius: source.lethalRadius! })
      body.alive = person.state().body?.alive ?? true
      const speed = knock ? Math.hypot(...knock.velocity) : 0
      if (!knock) {
        body.outcome = { distance: d, speed, fate: 'walks', from }
        continue
      }
      if (!knock.down) {
        // pushed but on its feet: it runs away from the blast
        body.scared = true
        body.heading = Math.atan2(body.at[0], body.at[1])
        body.speed = CROWD.run
        body.outcome = { distance: d, speed, fate: 'scared', from }
        continue
      }
      const out = !body.alive || knock.wounded === true || (knock.stunSeconds ?? 0) > OUT_STUN
      // two walkers crossing would make two dolls inside each other (the solver throws them apart): the second falls by clip
      const crowded = bodies.some((other) => other !== body && other.fall?.doll && Math.hypot(other.at[0] - body.at[0], other.at[1] - body.at[1]) < CROWD_GAP)
      if (hardest.has(body) && !crowded) {
        body.fall?.dispose()
        body.clip = null
        body.fall = dollFor(body, hardest.size)
        if (body.fall) {
          body.fall.blast(source, { conscious: !out })
          if (out && body.alive) body.fall.stayDown()
          body.outcome = { distance: d, speed, fate: !body.alive ? 'dead' : out ? 'out' : 'up', from }
          continue
        }
      }
      // a doll not among the hardest hit this time keeps going as it was
      if (body.fall) {
        body.outcome = { distance: d, speed, fate: body.outcome?.fate ?? 'out', from }
        continue
      }
      clipFor(body, [knock.away?.[0] ?? body.at[0], knock.away?.[2] ?? body.at[1]], 'knockout', knock, out)
      body.outcome = { distance: d, speed, fate: 'clip', from }
    }
    time = 0
    crowdAt = clock
    peak = null
  }

  const crowdReset = (): void => {
    scenario = 'crowd'
    makeCrowd()
    physicsWindow.clear()
    time = 0
    crowdAt = -1
    pendingBlast = -1
    peak = null
    ensure()
    host?.bench?.look(CROWD_VIEW.eye, CROWD_VIEW.target)
  }

  const crowdPeople = (): CrowdOutcome[] =>
    bodies.flatMap((body) => {
      const o = body.outcome
      if (!o) return []
      const m = body.fall?.metrics
      const moved = m ? (m.restShiftM >= 0 ? m.restShiftM : m.pelvisShiftM) : Math.hypot(body.at[0] - o.from[0], body.at[1] - o.from[1])
      return [{ distance: o.distance, moved, speed: o.speed, physics: body.fall !== null, fate: o.fate, takeoverDeg: m?.takeoverDeg ?? 0, peakHeight: m?.peakHeight ?? 0 }]
    })

  const api: QuedaFisicaApi = {
    get ready() {
      return ensure() && bodies.length > 0 && startsOf(0) !== null && (['knockout', 'shove', 'sweep'] as const).every((cause) => pure.fallReady(skeletons[0]!, cause))
    },
    get crowdReady() {
      return skeletons.every((skeleton, p) => startsOf(p) !== null && pure.fallReady(skeleton, 'knockout'))
    },
    get state() {
      return bodies[0]?.fall?.state ?? 'none'
    },
    get metrics() {
      return bodies[0]?.fall?.metrics ?? null
    },
    get allMetrics() {
      return bodies.map((body) => body.fall?.metrics ?? null)
    },
    get pelvises() {
      return bodies.map((body): [number, number, number] => {
        const i = skeletons[body.profile]!.index.get('pelvis')! * 3
        return [body.posed.position[i]!, body.posed.position[i + 1]!, body.posed.position[i + 2]!]
      })
    },
    get wrists(): [number, number] {
      const body = bodies[0]
      if (!body) return [0, 0]
      const skeleton = skeletons[body.profile]!
      return [body.posed.position[skeleton.index.get('wristL')! * 3 + 1]!, body.posed.position[skeleton.index.get('wristR')! * 3 + 1]!]
    },
    get time() {
      return time
    },
    get bodies() {
      return bodies.length
    },
    get stats() {
      return stats()
    },
    get crowd() {
      return { peak, people: crowdPeople() }
    },
    get blastShown() {
      return shown
    },
    get inFurniture() {
      return bodies.filter((body) => !body.fall && (!body.clip || body.clip.state === 'standing') && standingBlocked(body.at[0], body.at[1])).length
    },
    furnitureAt: (x, z) => standingBlocked(x, z),
    place(at, heading) {
      const body = bodies[0]
      if (!body) return
      body.fall?.dispose()
      body.fall = null
      body.clip = null
      body.at = [at[0], at[1]]
      body.heading = heading
      body.placed = false
      time = 0
    },
    reset,
    setBodies,
    setPhysicsN(count) {
      physicsN = Math.max(0, Math.round(count))
      host?.bench?.patch('physics_n', { value: String(physicsN) })
    },
    push(direction, impulse = SHOVE_IMPULSE, awake = true, way = 'auto') {
      pushAll(direction, impulse, !awake, way)
    },
    blast(from, at = BLAST_DISTANCE, charge = BLAST_TNT, awake = false) {
      return blastAll(from, at, charge, awake)
    },
    sweep(from, awake = true) {
      sweepAll(from, awake)
    },
    faint() {
      hitAll((fall) => fall.faint(), () => [0, -1], 'knockout')
    },
    winded() {
      hitAll((fall) => fall.winded(), () => [0, -1], 'knockout')
    },
    riseAndDie() {
      hitAll((fall) => fall.riseAndDie(), () => [0, -1], 'knockout', true)
    },
    crowdReset,
    crowdBlast,
  }

  /** What a button or a key does. The `conscious` flag is the bench's switch: off, the shove leaves the body limp. */
  const act = (what: Act): void => {
    if (what === 'front') pushAll(FROM_FRONT, shove, !conscious)
    else if (what === 'behind') pushAll(FROM_BEHIND, shove, !conscious)
    else if (what === 'left') pushAll(FROM_LEFT, shove, !conscious)
    else if (what === 'right') pushAll(FROM_RIGHT, shove, !conscious)
    else if (what === 'blast') blastAll([0, 1], distance, tnt)
    else if (what === 'sweepBehind') sweepAll('behind')
    else if (what === 'sweepLeft') sweepAll('left')
    else if (what === 'sweepRight') sweepAll('right')
    else if (what === 'faint') api.faint()
    else if (what === 'winded') api.winded()
    else if (what === 'riseDie') api.riseAndDie()
    else if (what === 'crowdBlast') {
      if (scenario !== 'crowd') crowdReset()
      crowdBlast()
    } else if (what === 'crowdReset') crowdReset()
    else if (what === 'limp') {
      conscious = !conscious
      host?.bench?.patch('conscious', { value: conscious })
    } else setBodies(Number(what.slice('bodies'.length)))
  }

  const text = {
    title: en ? 'Physical fall' : 'Queda física',
    front: en ? 'Shove from the front (Up)' : 'Empurrar pela frente (seta para cima)',
    behind: en ? 'Shove from behind (Down)' : 'Empurrar por trás (seta para baixo)',
    left: en ? 'Shove from the left side (Left)' : 'Empurrar de lado, esquerda (seta esquerda)',
    right: en ? 'Shove from the right side (Right)' : 'Empurrar de lado, direita (seta direita)',
    blast: en ? 'Blast near the bodies (Enter)' : 'Explosão perto dos corpos (Enter)',
    sweepBehind: en ? 'Sweep from behind (5)' : 'Rasteira por trás (5)',
    sweepLeft: en ? 'Sweep from the left (6)' : 'Rasteira da esquerda (6)',
    sweepRight: en ? 'Sweep from the right (7)' : 'Rasteira da direita (7)',
    faint: en ? 'Faint (8)' : 'Desmaio (8)',
    winded: en ? 'Blow to the stomach (9)' : 'Golpe no estômago (9)',
    riseDie: en ? 'Tries to get up and dies (-)' : 'Tenta levantar e morre (-)',
    crowdBlast: en ? 'Blast in the crowd (=)' : 'Explosão na multidão (=)',
    crowdReset: en ? 'Crowd again (Backspace)' : 'Reiniciar a multidão (Backspace)',
    conscious: en ? 'Conscious (off: limp) (0)' : 'Consciente (desligado: mole) (0)',
    bodies: en ? 'Bodies falling together (1 2 3 4)' : 'Corpos caindo juntos (1 2 3 4)',
    brace: en ? 'Forward fall: how the body breaks it' : 'Queda de frente: como amortece',
    shove: en ? 'Shove (N s)' : 'Empurrão (N s)',
    tnt: en ? 'Charge (kg of TNT)' : 'Carga (kg de TNT)',
    distance: en ? 'Distance of the charge (m)' : 'Distância da carga (m)',
    physicsN: en ? 'Bodies in physics at most (nearest the camera)' : 'Corpos em física no máximo (mais perto da câmera)',
    light: en ? `Light solver above ${LIGHT_ABOVE} dolls` : `Solver leve acima de ${LIGHT_ABOVE} ragdolls`,
    physics: en ? 'Ragdoll physics, mean (2 s)' : 'Física dos ragdolls, média (2 s)',
    p95: en ? 'Ragdoll physics, p95 (2 s)' : 'Física dos ragdolls, p95 (2 s)',
    frame: en ? 'Frame (2 s)' : 'Quadro (2 s)',
    fps: 'fps',
    active: en ? 'Bodies in physics / by clip / total' : 'Corpos em física / por clipe / total',
  }
  const actions: readonly { readonly id: string; readonly name: string; readonly what: Act }[] = [
    { id: 'push_front', name: text.front, what: 'front' },
    { id: 'push_behind', name: text.behind, what: 'behind' },
    { id: 'push_left', name: text.left, what: 'left' },
    { id: 'push_right', name: text.right, what: 'right' },
    { id: 'blast', name: text.blast, what: 'blast' },
    { id: 'sweep_behind', name: text.sweepBehind, what: 'sweepBehind' },
    { id: 'sweep_left', name: text.sweepLeft, what: 'sweepLeft' },
    { id: 'sweep_right', name: text.sweepRight, what: 'sweepRight' },
    { id: 'faint', name: text.faint, what: 'faint' },
    { id: 'winded', name: text.winded, what: 'winded' },
    { id: 'rise_die', name: text.riseDie, what: 'riseDie' },
    { id: 'crowd_blast', name: text.crowdBlast, what: 'crowdBlast' },
    { id: 'crowd_reset', name: text.crowdReset, what: 'crowdReset' },
  ]

  return {
    id: QUEDA_FISICA_AREA_ID,
    name: en ? 'Physical fall (prototype)' : 'Queda física (protótipo)',
    group: en ? 'Characters' : 'Personagens',
    items: () => [],
    area: (): ModuleArea => ({ placements: [], view: viewOf(wanted) }),
    controls: (): ModuleControl[] => [
      ...actions.map((action): ModuleControl => ({ kind: 'action', id: action.id, name: action.name })),
      { kind: 'boolean', id: 'conscious', name: text.conscious, default: true },
      { kind: 'choice', id: 'bodies', name: text.bodies, options: BODY_COUNTS.map((n) => ({ id: String(n), name: String(n) })), default: '1' },
      { kind: 'choice', id: 'brace', name: text.brace, options: ['auto', ...BRACE_KINDS].map((id) => ({ id, name: id })), default: 'auto' },
      { kind: 'choice', id: 'shove', name: text.shove, options: [SHOVE_LIGHT, SHOVE_IMPULSE].map((n) => ({ id: String(n), name: String(n) })), default: String(SHOVE_IMPULSE) },
      { kind: 'choice', id: 'tnt', name: text.tnt, options: TNT_CHOICES.map((n) => ({ id: String(n), name: String(n) })), default: String(BLAST_TNT) },
      { kind: 'choice', id: 'distance', name: text.distance, options: DISTANCE_CHOICES.map((n) => ({ id: String(n), name: String(n) })), default: String(BLAST_DISTANCE) },
      { kind: 'choice', id: 'physics_n', name: text.physicsN, options: [1, 4, 8, 16, 24].map((n) => ({ id: String(n), name: String(n) })), default: String(PHYSICS_N) },
      { kind: 'boolean', id: 'light', name: text.light, default: true },
    ],
    metrics: (): ModuleMetric[] => [
      { id: 'physics_ms', name: text.physics, unit: 'ms', digits: 2, read: () => stats().physicsMean },
      { id: 'physics_p95_ms', name: text.p95, unit: 'ms', digits: 2, read: () => stats().physicsP95 },
      { id: 'frame_window_ms', name: text.frame, unit: 'ms', digits: 1, read: () => stats().frameMs },
      { id: 'fps_window', name: text.fps, digits: 0, read: () => stats().fps },
      { id: 'active_bodies', name: text.active, read: () => `${stats().active} / ${stats().clip} / ${bodies.length}` },
    ],
    quedaFisica: api,
    attach(lent) {
      host = lent
      const stopChange = lent.bench?.onChange((change) => {
        if (change.kind === 'action') {
          const action = actions.find((entry) => entry.id === change.id)
          if (action) act(action.what)
        } else if (change.kind === 'control') {
          const value = String(change.value)
          if (change.id === 'conscious') conscious = change.value === true
          else if (change.id === 'bodies' && Number(value) !== wanted) setBodies(Number(value))
          else if (change.id === 'brace') brace = (BRACE_KINDS as readonly string[]).includes(value) ? (value as BraceKind) : 'auto'
          else if (change.id === 'shove') shove = Number(value) || SHOVE_IMPULSE
          else if (change.id === 'tnt') tnt = Number(value) || BLAST_TNT
          else if (change.id === 'distance') distance = Number(value) || BLAST_DISTANCE
          else if (change.id === 'physics_n') physicsN = Number(value) || PHYSICS_N
          else if (change.id === 'light') lightAuto = change.value === true
        }
      })
      makeGrid()
      ask()
      const stopFrame = lent.onFrame((dt) => {
        if (dt > 0) {
          frameDt = dt
          clock += dt
          frameWindow.add(clock, dt)
        }
        if (pendingBlast >= 0) crowdBlast(pendingBlast)
        if (crowdAt >= 0 && !peak && clock - crowdAt >= WINDOW) peak = stats()
        if (clock - hudAt >= HUD_EVERY) {
          hudAt = clock
          const n = stats()
          hud.show([
            `${text.title}: ${n.bodies} ${en ? 'bodies' : 'corpos'} · ${n.active} ${en ? 'in physics' : 'em física'} · ${n.clip} ${en ? 'by clip' : 'por clipe'} · N ${physicsN}${lightAuto && n.active > LIGHT_ABOVE ? (en ? ' · light solver' : ' · solver leve') : ''}`,
            `${en ? 'ragdoll physics' : 'física dos ragdolls'}: ${en ? 'mean' : 'média'} ${n.physicsMean.toFixed(2)} ms · p95 ${n.physicsP95.toFixed(2)} ms`,
            `${en ? 'frame' : 'quadro'}: ${n.frameMs.toFixed(1)} ms · ${n.fps.toFixed(0)} fps (${en ? 'last 2 s' : 'últimos 2 s'})`,
          ])
        }
        if (!ensure()) return
        for (const body of bodies) {
          body.before.position.set(body.posed.position)
          body.before.orientation.set(body.posed.orientation)
          if (body.fall) {
            body.fall.pose(body.posed)
            // in the crowd a body is where its doll is: the next hit finds it there
            if (scenario === 'crowd') {
              const pelvis = skeletons[body.profile]!.index.get('pelvis')! * 3
              body.at[0] = body.posed.position[pelvis]!
              body.at[1] = body.posed.position[pelvis + 2]!
            }
          } else if (body.clip) body.clip.pose(body.posed)
          else standPose(body, body.posed)
          if (!body.gpu && drawn?.supported) {
            body.gpu = drawn.add(skeletons[body.profile]!, lookOf(body.profile), bodies.length)
            if (body.gpu) body.mannequin.root.visible = false
          }
          if (body.gpu && drawn?.supported) drawn.set(body.gpu, body.posed, skinning.ORIGIN)
          else {
            body.mannequin.root.visible = true
            body.mannequin.apply(body.posed)
          }
        }
        drawn?.commit()
      })
      // the keys of the page: in the capture phase, so the room's own bindings of the same keys (the hotbar digits) stay out of the way
      const onKey = (event: KeyboardEvent): void => {
        const what = (KEYS as Readonly<Record<string, Act>>)[event.code]
        if (!what || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
        const target = event.target
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return
        event.preventDefault()
        event.stopImmediatePropagation()
        act(what)
      }
      globalThis.addEventListener?.('keydown', onKey, true)
      return () => {
        stopChange?.()
        stopFrame()
        globalThis.removeEventListener?.('keydown', onKey, true)
        hud.dispose()
        stopPhase?.()
        stopPhase = null
        disposeBodies()
        drawn?.dispose()
        drawn = null
        offFrame = null
        host = null
      }
    },
  }
}
