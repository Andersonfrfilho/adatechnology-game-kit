import { skeleton as pure } from '@adatechnology/game-characters'
import type { ModuleControl, ModuleHost } from '@adatechnology/game-contracts'
import { IMPACT_DEFAULTS, STREET_KINDS, createImpactTracker, createPedestrianFlow, pressedCrowd } from '@adatechnology/game-crowd'
import type { Pedestrian, PedestrianBehaviour, PedestrianBlow, PedestrianBump, PedestrianFlow, PedestrianKind, PedestrianStats, StreetLayout } from '@adatechnology/game-crowd'
import { isPhysicsServices } from '@adatechnology/game-physics'
import type { PhysicsLoop } from '@adatechnology/game-physics'

import { createMannequin, defaultHairOf } from '../mannequin'
import type { Mannequin } from '../mannequin'
import { bakeOf, createMannequinCrowd } from '../mannequin-gpu'
import type { CrowdBody, MannequinCrowd } from '../mannequin-gpu'
import type { MannequinBody } from './mannequin-bodies'
import { naturalSpeedOf } from './mannequin-avatar'
import { fallRiseClipIdsOf, handedFallOf } from './mannequin-fall-rise'
import { facingIndexOf } from './mannequin-play-logic'
import { lookWanted, newGaze, stepGaze } from './mannequin-npc'
import type { GazeState } from './mannequin-npc'
import { createShoveLayer, shovePlanOf } from './mannequin-shove'
import { carriedPlace, drawnFootprintOf, riseCarryOf } from './street-settle'
import type { RiseCarry } from './street-settle'
import type { ShoveLayer } from './mannequin-shove'
import type { OffFrame } from './off-frame'
import type { THREE_NS, Three } from '../three'

/**
 * The street of the mannequin area's play mode (owner, 2026-12-20: "esbarrões"; "o teste de esbarrões poderia ser feito em um cenário de várias pessoas caminhando"): N mannequins walking a
 * stretch of street each to its own destination (`createPedestrianFlow` of game-crowd: the walks, the stepping round, the lapses and the bumps), the player among them walking or running.
 * This file only draws: each walker plays its body's walk at the speed the flow gives it, and a bump's reaction the SDK made (`skeleton.staggerOf`, `fallOf` of the cause `bump`): the jolt of the
 * trunk over the walk, the steps of a stumble (their clip solved in the worker: `steppingKeysKind`), the shove's fall and getting up (`groundKeysKind`), and the look at whoever bumped it
 * (`lookWanted`, `stepGaze`, `applyGazeToward`: the head first, the trunk helping).
 *
 * The point of extension: the walkers' `kinds` and `behaviour` go to the flow as they are (a horde, a rush), and `bodyOf` says which body draws a kind (a person of the grid today, an undead
 * type tomorrow); nothing else here names a body or a behaviour.
 *
 * It also measures itself (`stats.timing`): the flow's step, each body's pose (the clips sampled, the layers, the skeleton posed) and its drawing (`Mannequin.apply`: the joints and the skin), the
 * clips the worker solved, the bodies built. That is the main thread's time, not the GPU's.
 *
 * The bodies are drawn on the GPU by default (`drawing: 'gpu'`, spec of the hordes, 2026-12-20: `mannequin-gpu/`): the same mannequin baked once per kind of body, skinned in the vertex shader,
 * every body of a kind in one draw call per surface; the CPU only writes each body's bones. `'rich'` draws each body as its own mannequin (the joints and the skin on the CPU, ~113 draw calls),
 * `'both'` builds the two for a comparison (`showDrawing`).
 */

/** How the walkers are drawn (see the file's note). */
export type StreetDrawing = 'gpu' | 'rich' | 'both'

/**
 * What lays the ground of the street: the page gives game-kit-scene's `attachStreetStretch` (game-urban's asphalt and the kerbs of `attachStreet`, CLAUDE.md §17), the one way the kit lays a
 * street; this package does not depend on the scene preset (it would close a cycle of packages). Without it the walkers cross the room's floor.
 */
export type StreetGround = (params: {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly frame: { readonly x0: number; readonly x1: number; readonly axisZ: number; readonly halfRoad: number }
  readonly seed: number
  readonly roadColor?: number
}) => { dispose(): void }

/** The player's body: where it stands, where it faces, its mass and the radius of the capsule it walks in (what the walkers' capsules meet). */
export type StreetPlayer = { readonly x: number; readonly z: number; readonly yaw: number; readonly mass: number; readonly radius: number }

export type MannequinStreetOptions = {
  /** The host's three.js (read when the street is laid: the module is made before the room lends it). */
  readonly THREE: () => Three
  readonly scene: () => THREE_NS.Object3D | null
  /** The host's physics loop the walkers walk in (`ModuleHost.physics`), or null: without it the street is not laid. */
  readonly physics: () => PhysicsLoop | null
  readonly ground?: StreetGround
  readonly grid: readonly MannequinBody[]
  readonly skeletonOf: (body: MannequinBody) => pure.Skeleton
  readonly animationOf: (skeleton: pure.Skeleton, id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  readonly solve: OffFrame['solve']
  /** The player's body where it stands now, or null (not in play). */
  readonly player: () => StreetPlayer | null
  /** A walker bumped the player: the push it took (`MannequinPlay.pushPlayer`). */
  readonly pushPlayer: (push: { readonly away: readonly [number, number]; readonly energy: number; readonly cause: 'bump'; readonly spin: number; readonly balance: pure.ShoveBalance; readonly give: number; readonly flowKind: pure.BumpKind; readonly took?: (seconds: number) => void }) => pure.BumpKind | null
  /** The kinds of the flow (default `STREET_KINDS`, their masses replaced by their bodies'), what each wants (default the flow's `WALKERS`) and the body that draws a kind (default the grid body of its id). */
  readonly kinds?: readonly PedestrianKind[]
  readonly behaviour?: PedestrianBehaviour
  readonly bodyOf?: (kind: PedestrianKind) => MannequinBody
  /** The play mode the street is a mode of (`pick` enters it); left out, `pick` only lays or takes away the street. */
  readonly play?: StreetPlay
  /** How the walkers are drawn when `start` does not say (default `'gpu'`). */
  readonly drawing?: StreetDrawing
}

/** What the street spends on the main thread, averaged over the frames since `resetTiming` (milliseconds), and the work handed to the worker. */
export type StreetTiming = {
  readonly frames: number
  /** The flow inside the physics loop (its decisions and the engine's sweeps of its capsules: `PedestrianFlow.frameMs`) and the street's draining of it. */
  readonly flowMs: number
  /** The whole world's fixed steps per frame (`PhysicsLoop.frame.stepMs`: every body of the room, the walkers' shadows among them). */
  readonly physicsMs: number
  readonly poseMs: number
  readonly applyMs: number
  /** Per body drawn: its pose and its drawing. */
  readonly poseMsPerBody: number
  readonly applyMsPerBody: number
  readonly stepMs: number
  readonly stepP95: number
  readonly seconds: number
  /** Clips the worker (or the fallback) solved and their rate per second of the window. */
  readonly clips: number
  readonly clipsPerSecond: number
}

/**
 * A blow of the player at the walkers (owner, 2026-12-21: "estou batendo neles e nada acontece"): where the player stands and looks (the room's yaw, as `facingIndexOf` reads it), how far its
 * blow reaches and the angle of the cone it hits in (the same test the bodies about take: `HIT_REACH_EXTRA`, `HIT_ANGLE`), and the force (`PedestrianBlow`).
 */
export type StreetBlow = Omit<PedestrianBlow, 'away' | 'from'> & { readonly player: { readonly x: number; readonly z: number; readonly yaw: number }; readonly reach: number; readonly angle: number }

export type MannequinStreet = {
  readonly active: boolean
  /** The nearest walker on its feet in the blow's reach and cone takes it (`PedestrianFlow.strike`): its id and what it did to it; null when the blow reached nobody (or the street is not laid). */
  strike(blow: StreetBlow): { readonly id: number; readonly kind: pure.BumpKind | null } | null
  /** The bench's choice (`STREET_CONTROL`: '0' off, or how many walkers): the play mode entered with the player's body alone (`entered` then puts the area's other things away) and the street laid. */
  pick(value: string, entered: () => void): void
  /** Lays `count` walkers on a street centred at `centre` (default 6 m in front of the player), seeded. With `pressed` they are a pressed crowd (`pressedCrowd` of game-crowd: standing, shoulders touching, 4.6 people/m2). */
  start(count: number, options?: { readonly seed?: number; readonly centre?: readonly [number, number]; readonly length?: number; readonly width?: number; readonly drawing?: StreetDrawing; readonly pressed?: boolean }): void
  /** With `drawing: 'both'`: which of the two drawings shows (the same bodies in the same pose). */
  showDrawing(which: 'gpu' | 'rich'): void
  /** Bakes the street's kinds of body for the GPU off the frame (the area's load, before the street is laid); resolves when they are baked. */
  warm(): Promise<void>
  /** Holds walker `id` in a demo clip's pose at `t` seconds (the comparison prints: a deep crouch), or lets it go (null). Drawing only: the flow still moves it. */
  pin(id: number, pose: { readonly clip: string; readonly t: number } | null): void
  stop(): void
  step(dt: number): void
  /** Resolves when every walker is built and the clips asked so far are back. */
  ready(): Promise<void>
  readonly flow: PedestrianFlow | null
  readonly street: StreetLayout | null
  readonly stats: {
    readonly count: number
    readonly built: number
    readonly flow: Readonly<PedestrianStats> | null
    readonly time: number
    readonly bumps: readonly { readonly time: number; readonly a: number; readonly b: number | 'player'; readonly kinds: readonly [string, string]; readonly energies: readonly [number, number]; readonly closing: number; readonly chain: number }[]
    readonly timing: StreetTiming
    readonly clipsAsked: number
    readonly clipsDone: number
    readonly drawing: StreetDrawing
    /** Draw calls of the bodies as they show now (the GPU batches' groups, a rich mannequin's pieces). */
    readonly bodyDrawCalls: number
    /** Per kind of body drawn on the GPU: its bodies, its baked geometry, the fit of its weights and the bake's time. */
    readonly gpu: MannequinCrowd['kinds']
  }
  resetTiming(): void
  /** A walker as drawn: its place, yaw, state, the look (degrees, the head's yaw from the body's front) and who it looks at. */
  walker(id: number): { readonly x: number; readonly z: number; readonly yaw: number; readonly state: string; readonly head: number; readonly lookAt: number | 'player' | null; readonly reaction: string | null; readonly sideways: number; readonly built: boolean; readonly down: string | null; readonly rise: string | null; readonly pose: Float64Array; readonly pelvis: readonly [number, number, number] } | null
}

/** The bench's choice of the street: how many walkers cross in front of the player ('0' off). */
export const STREET_CONTROL = 'street'
/** 'dense' is the pressed crowd of 36 (a queue, a show): the one where the chain of a fall becomes a domino. */
export const STREET_DENSE = 'dense'
export const STREET_COUNTS: readonly string[] = ['0', '10', '30', '60', STREET_DENSE]
export const streetControlOf = (language: 'en' | 'pt-BR'): ModuleControl => ({
  kind: 'choice',
  id: STREET_CONTROL,
  name: language === 'en' ? 'Street: walkers (bumps)' : 'Rua: pedestres (esbarrões)',
  options: STREET_COUNTS.map((count) => ({ id: count, name: count === '0' ? (language === 'en' ? 'off' : 'desligado') : count === STREET_DENSE ? (language === 'en' ? 'pressed crowd (36)' : 'multidão espremida (36)') : count })),
  default: '0',
})

/** What the street needs of the play mode: the player's body, its push, and entering it with the body alone. */
export type StreetPlay = {
  readonly active: boolean
  readonly avatar: { readonly skeleton: pure.Skeleton; readonly root: { readonly rotation: { readonly y: number } } } | null
  enter(bodyId?: string, options?: { readonly crowd?: boolean }): void
  exit(): void
  pushPlayer: MannequinStreetOptions['pushPlayer']
}

/** The street as a mode of the play mode of the mannequin area: the room's three.js, scene and player read through `host`, the player's push through `play`. */
export const createStreetMode = (options: Omit<MannequinStreetOptions, 'THREE' | 'scene' | 'physics' | 'player' | 'pushPlayer'> & { readonly play: StreetPlay; readonly host: () => ModuleHost | null }): MannequinStreet => {
  const { play, host, ...rest } = options
  return createMannequinStreet({
    ...rest,
    THREE: () => host()?.THREE as Three,
    scene: () => (host()?.scene as THREE_NS.Object3D | undefined) ?? null,
    physics: () => {
      const services = host()?.physics
      return isPhysicsServices(services) ? services.loop : null
    },
    player: () => {
      const me = play.avatar
      const player = host()?.player()
      // where the body faces (the flow's yaw: its front is (sin yaw, cos yaw)): the room's yaw is the view's, which looks down -z at 0, half a turn from the body's front
      return me && player ? { x: player.position[0], z: player.position[2], yaw: me.root.rotation.y, mass: me.skeleton.measures.mass, radius: player.radius ?? PLAYER_SHOULDERS } : null
    },
    pushPlayer: (push) => play.pushPlayer(push),
    play,
  })
}

/** The shared clips of one body (every walker drawn by it): its walk and the walk's speed, its stumbles' steps by way and count, its fall clips compiled, its layer of the arms and the trunk. */
type BodyClips = {
  readonly skeleton: pure.Skeleton
  readonly walk: pure.CompiledSequence
  readonly walkSpeed: number
  readonly walkDuration: number
  readonly steps: Map<string, { readonly plan: pure.Stepping; readonly compiled: pure.CompiledSequence } | null>
  readonly downs: Map<string, { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence }>
  readonly layer: ShoveLayer
  readonly layerPoses: Map<string, Float64Array>
  /** The after-bump gesture's layer of the frame (one per body, rewritten each time: the gesture is laid every frame). */
  readonly gestureLayer: Float64Array
  readonly range: pure.GazeRange
  fallAsked: boolean
}

type Walker = {
  readonly agent: Pedestrian
  readonly body: MannequinBody
  readonly clips: BodyClips
  mannequin: Mannequin | null
  /** Its draw calls as a rich mannequin (its pieces' groups), counted when it is built. */
  richCalls: number
  gpu: CrowdBody | null
  pinned: { readonly compiled: pure.CompiledSequence; readonly t: number } | null
  readonly place: { x: number; z: number; yaw: number }
  readonly pose: Float64Array
  readonly shown: Float64Array
  readonly posed: pure.PosedSkeleton
  phase: number
  breath: number
  readonly gaze: GazeState
  head: number
  /** The reaction being drawn (the flow's object: a new one starts its drawing). */
  drawn: unknown
  /** A stumble's steps playing: `fallback` when they stand for a fall whose clips are not back (the flow does not move the body then: it is moved by the steps' shift once they end). */
  stagger: { readonly key: string; readonly plan: pure.Stepping; readonly recovery: pure.ShoveRecovery; readonly start: readonly [number, number, number]; t: number; readonly fallback: boolean; moved: boolean } | null
  down: { readonly plan: pure.FallPlan; phase: 'fall' | 'lie' | 'rise'; t: number; readonly from: Float64Array } | null
  /** On its feet again: where it rose, drawn there until the flow's body reaches it (`street-settle.ts`). */
  carry: RiseCarry | null
  /** The pose it had when its state changed, blended away over `blendFor` seconds. */
  readonly from: Float64Array
  blend: number
  blendFor: number
  state: string
  /** How far its shoulder is turned to slip by (0 to 1, following the flow's `passing`) and the chest's turn at the full slip (degrees, + its front to the left). */
  sideways: number
  sideTurn: number
}

/** Seconds the shoulder takes to turn for a passage, and to turn back (CHOSEN: a quarter of a second, a step). */
const SIDEWAYS_EASE = 0.25
/** The player's half shoulder width when the host does not say the radius of its capsule. */
const PLAYER_SHOULDERS = 0.22
/**
 * The player's speeds as the flow reads them (`createImpactTracker` of game-crowd, its `IMPACT_DEFAULTS`: the speed it arrived at the contact with is kept through it). No teleport cut here: the
 * street has always read every move of the player as a speed.
 */
const PLAYER_IMPACT = { ...IMPACT_DEFAULTS, teleport: Infinity }
/** How far beyond the two radii the player's capsule rests from a walker's (m; `FlowExternal.skin`): measured in this room, 0.558 to 0.564 m between axes against the radii 0.23 and 0.3 (2.8 to 3.4 cm), 3.6 cm taken. */
const PLAYER_SKIN = 0.036
/** Seconds a walker blends from the pose it had into a new state (into a stumble, back to the walk). */
const BLEND_IN = 0.12
const BLEND_OUT = 0.3
/** The ways and counts of the stumbles asked for ahead for each body (back and the two sides and the diagonals behind: what a bump from the front or a side makes, 1 and 2 steps). */
const SECTORS_AHEAD: readonly number[] = [4, 2, 6, 3, 5]
const COUNTS_AHEAD: readonly number[] = [1, 2]
/** The look at the one who bumped: its pitch (degrees down: at a face of the same height, level). */
const LOOK_PITCH = 0
const inhaleAt = (seconds: number): number => (1 - Math.cos((2 * Math.PI * seconds) / 3)) / 2
const DEG = 180 / Math.PI

export const createMannequinStreet = (options: MannequinStreetOptions): MannequinStreet => {
  let flow: PedestrianFlow | null = null
  let walkers: Walker[] = []
  let floor: { dispose(): void } | null = null
  let active = false
  let drawing: StreetDrawing = options.drawing ?? 'gpu'
  let crowd: MannequinCrowd | null = null
  let showing: 'gpu' | 'rich' = 'gpu'
  /** Walkers of each kind of body (skeleton and hair): the capacity of its GPU batch. */
  let kindCounts = new Map<pure.Skeleton, Map<string, number>>()
  let clock = 0
  /** The falls so far: each fall's seed is salted with who fell and this count (`pure.fallSeedOf`), so two falls of a walker differ and every run is alike. */
  let falls = 0
  const bodyClips = new Map<pure.Skeleton, BodyClips>()
  let queue: Walker[] = []
  const bumps: { time: number; a: number; b: number | 'player'; kinds: [string, string]; energies: [number, number]; closing: number; chain: number }[] = []
  let clipsAsked = 0
  let clipsDone = 0
  const waiters: (() => void)[] = []
  // the timing window
  let frames = 0
  let flowMs = 0
  let physicsMs = 0
  let poseMs = 0
  let applyMs = 0
  let drawn = 0
  let windowSeconds = 0
  let windowClips = 0
  let stepTimes: number[] = []
  // the player's speed, from its moves between frames
  const playerSpeed = createImpactTracker(PLAYER_IMPACT)
  /** The player thrown down or off its feet by a walker's bump, and when (`clock`): its trunk topples onto the walkers it falls on, as a walker's does (`bump-chain.ts`). */
  let playerThrown: { readonly fall: pure.Toppling; readonly since: number; readonly from: readonly [number, number]; readonly generation: number } | null = null

  const bodyOf = options.bodyOf ?? ((kind: PedestrianKind): MannequinBody => options.grid.find((body) => body.id === kind.id) ?? options.grid.find((body) => body.id === 'average_m') ?? options.grid[0]!)
  const kinds = (options.kinds ?? STREET_KINDS).map((kind) => ({ ...kind, mass: options.skeletonOf(bodyOf(kind)).measures.mass }))

  const clipsOf = (skeleton: pure.Skeleton): BodyClips => {
    let clips = bodyClips.get(skeleton)
    if (clips) return clips
    const animation = options.animationOf(skeleton, 'walk')
    if (!animation) throw new Error('street: the body has no walk')
    const walk = pure.compileSequence(skeleton, animation)
    clips = { skeleton, walk, walkSpeed: naturalSpeedOf(skeleton, walk), walkDuration: animation.duration, steps: new Map(), downs: new Map(), layer: createShoveLayer(skeleton), layerPoses: new Map(), gestureLayer: pure.createPose(skeleton), range: pure.gazeRangeOf(skeleton), fallAsked: false }
    bodyClips.set(skeleton, clips)
    for (const sector of SECTORS_AHEAD) for (const count of COUNTS_AHEAD) askSteps(clips, sector, count)
    askFalls(clips)
    return clips
  }
  /** Resolves the waiters of `ready` once every body is built and every clip asked is back. */
  const settle = (): void => {
    if (clipsDone >= clipsAsked && queue.length === 0) for (const resolve of waiters.splice(0)) resolve()
  }
  const settleOne = (): void => {
    clipsDone++
    windowClips++
    settle()
  }
  /** Asks the worker for the steps of a stumble toward `sector` with `count` steps of this body (once). */
  const askSteps = (clips: BodyClips, sector: number, count: number): void => {
    const key = `${sector}:${count}`
    if (clips.steps.has(key)) return
    clips.steps.set(key, null)
    const plan = shovePlanOf(sector, count)
    clipsAsked++
    options.solve(
      pure.steppingKeysKind,
      { measures: clips.skeleton.measures, plan },
      () => pure.solveSteppingKeys({ measures: clips.skeleton.measures, plan }),
      () => active,
      (out) => {
        const sequence: pure.DemoSequence = { id: `bump-steps-${key}`, name: { en: key, 'pt-BR': key }, duration: plan.duration, keys: [...out.keys], continuous: true, loop: false }
        clips.steps.set(key, { plan, compiled: pure.compileSequence(clips.skeleton, sequence) })
      },
      () => {
        if (clips.steps.get(key) === null) clips.steps.delete(key)
        settleOne()
      },
    )
  }
  /** Asks the worker for the ground clips of every way a bump may fell this body (the shove's, `fallClipIdsOf('bump')`, and the limp ones of a blow, `'knockout'`). */
  const askFalls = (clips: BodyClips): void => {
    if (clips.fallAsked) return
    clips.fallAsked = true
    // with the one-leg rises of both hands (a kind of body is cast right- and left-handed: `mannequin-fall-rise.ts`)
    for (const clip of fallRiseClipIdsOf(['bump', 'knockout'], 'both')) {
      if (pure.ground.groundKeysReady(clips.skeleton, clip)) continue
      clipsAsked++
      options.solve(
        pure.groundKeysKind,
        { measures: clips.skeleton.measures, clip },
        () => ({ clip, keys: (options.animationOf(clips.skeleton, clip) as pure.ground.GroundAnimation).keys }),
        () => active,
        (out) => pure.ground.seedGroundKeys(clips.skeleton, out.clip, out.keys),
        settleOne,
      )
    }
  }
  const downClipOf = (clips: BodyClips, id: string): { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence } => {
    let clip = clips.downs.get(id)
    if (!clip) {
      const animation = options.animationOf(clips.skeleton, id) as pure.ground.GroundAnimation
      clips.downs.set(id, (clip = { animation, compiled: pure.compileSequence(clips.skeleton, animation) }))
    }
    return clip
  }
  /** The angles of a jolt as a pose layer of this body (cached by the angles). */
  const layerPoseOf = (clips: BodyClips, angles: Readonly<Record<string, number>>): Float64Array => {
    const key = JSON.stringify(angles, (_, value: unknown) => (typeof value === 'number' ? Math.round(value * 10) / 10 : value))
    let pose = clips.layerPoses.get(key)
    if (!pose) {
      clips.layerPoses.set(key, (pose = pure.ground.declaredPose(clips.skeleton, angles)))
      if (clips.layerPoses.size > 64) clips.layerPoses.delete(clips.layerPoses.keys().next().value!)
    }
    return pose
  }

  /** The street's GPU bodies (made on the first walker drawn on the GPU). */
  const crowdOf = (): MannequinCrowd => (crowd ??= createMannequinCrowd(options.THREE(), options.scene, { solve: options.solve }))
  const lookOf = (walker: Walker): { readonly hair: ReturnType<typeof defaultHairOf>; readonly extra: readonly pure.CompiledSequence[] } => ({ hair: defaultHairOf(walker.body), extra: [walker.clips.walk] })

  /** Builds a walker's drawing: `rich` when it made a rich mannequin (the frame's budget is spent), `wait` when its kind of body still bakes off the frame (it stays in the queue). */
  const build = (walker: Walker): 'rich' | 'gpu' | 'wait' => {
    const look = lookOf(walker)
    if (drawing !== 'rich' && !walker.gpu) {
      const body = crowdOf().add(walker.clips.skeleton, look, kindCounts.get(walker.clips.skeleton)?.get(look.hair) ?? 1)
      if (!body) return 'wait'
      walker.gpu = body
      crowdOf().setVisible(drawing === 'gpu' || showing === 'gpu')
    }
    if (drawing === 'gpu') return 'gpu'
    const mannequin = createMannequin(walker.clips.skeleton, { THREE: options.THREE(), chestProfile: 'auto', hair: look.hair })
    mannequin.root.name = `street-${walker.agent.id}-${walker.body.id}`
    mannequin.root.visible = drawing === 'rich' || showing === 'rich'
    options.scene()?.add(mannequin.root)
    walker.mannequin = mannequin
    let calls = 0
    mannequin.root.traverse((object) => {
      const mesh = object as THREE_NS.Mesh
      if (!mesh.isMesh) return
      for (let up: THREE_NS.Object3D | null = mesh; up && up !== mannequin.root; up = up.parent) if (!up.visible) return
      calls += Array.isArray(mesh.material) ? Math.max(1, mesh.geometry.groups.length) : 1
    })
    walker.richCalls = calls
    return 'rich'
  }

  /** The renderer cannot draw the GPU bodies (no WebGL2): every walker is drawn rich instead (README, "The mannequin on the GPU"). */
  const fallBackToRich = (): void => {
    crowd?.dispose()
    crowd = null
    drawing = 'rich'
    showing = 'rich'
    for (const walker of walkers) {
      walker.gpu = null
      if (!walker.mannequin && !queue.includes(walker)) queue.push(walker)
    }
  }

  const startBlend = (walker: Walker, seconds: number): void => {
    walker.from.set(walker.shown)
    walker.blend = 0
    walker.blendFor = seconds
  }

  /** A new reaction of the flow: the drawing it starts (the stumble's steps from where the body stands, the fall, the jolt is read each frame off the reaction). */
  const startReaction = (walker: Walker): void => {
    const agent = walker.agent
    const reaction = agent.reaction
    walker.drawn = reaction
    walker.stagger = null
    if (!reaction) return
    const clips = walker.clips
    if (reaction.outcome.kind === 'stagger' && reaction.stagger?.recovery) {
      // a bump's stumble keeps its arms by the body and turns the chest (the shoulder bump: `staggerOf` gives the bump's recovery); the open arms are a shove's
      const recovery = reaction.stagger.recovery
      const sector = pure.shoveSectorOf(reaction.request.direction)
      askSteps(clips, sector, recovery.count)
      walker.stagger = { key: `${sector}:${recovery.count}`, plan: shovePlanOf(sector, recovery.count), recovery, start: [agent.x, agent.z, agent.yaw], t: 0, fallback: false, moved: false }
      startBlend(walker, BLEND_IN)
    } else if (reaction.outcome.kind === 'fall') {
      const side = reaction.outcome.side
      // a blow's fall is limp, as a knockout's (never the lying down of a sweep, never the shove's open arms): while its clips are not back there is no plan (it stumbles below), never a shove's fall; a bump's is a shove's
      const seed = pure.fallSeedOf(reaction.request, `${agent.id}#${++falls}`)
      // the walker's handedness by its id: it gets up firm or one leg after the other, the leg of its strong side ahead (a knockout always on one leg)
      const hand = pure.handednessOfSeed(agent.id)
      const plan = reaction.limp === true
        ? (pure.fallReady(clips.skeleton, 'knockout', undefined, hand) ? pure.fallOf(clips.skeleton, handedFallOf({ ...reaction.request, cause: 'knockout' }, hand), seed) : null)
        : pure.fallReady(clips.skeleton, 'bump', side, hand) ? pure.fallOf(clips.skeleton, handedFallOf(reaction.request, hand), seed) : null
      if (plan) {
        walker.down = { plan, phase: 'fall', t: 0, from: Float64Array.from(walker.shown) }
        const fall = downClipOf(clips, plan.down).animation.duration / plan.rate
        const rise = downClipOf(clips, plan.up).animation.duration
        flow?.holdFor(agent.id, fall + plan.lie + rise)
      } else {
        // its fall's clips are not back yet: it stumbles as far as a body goes (as a shoved body does)
        const sector = pure.shoveSectorOf(reaction.request.direction)
        const count = pure.SHOVE_RULES.maxSteps
        askSteps(clips, sector, count)
        const plan2 = shovePlanOf(sector, count)
        // the shove's steps with the bump's chest and arms by the body (`bumpRecoveryOf`): never the shove's open arms
        const steps = pure.shoveRecoveryOf(pure.shoveSectorWay(sector), { kind: 'stagger', ratio: 0.95, margin: 1, steps: count, hard: false, side: pure.shoveSideOf(pure.shoveSectorWay(sector)) })!
        const recovery = pure.bumpRecoveryOf(steps, pure.shoveSectorWay(sector), reaction.outcome)
        walker.stagger = { key: `${sector}:${count}`, plan: plan2, recovery, start: [agent.x, agent.z, agent.yaw], t: 0, fallback: true, moved: false }
        startBlend(walker, BLEND_IN)
      }
    }
  }

  /** Where the body stands in the world while its steps play: where it stood, plus the steps' frame turned by its yaw. */
  const steppingPlace = (stagger: NonNullable<Walker['stagger']>): [number, number, number] => {
    const frame = pure.steppingFrameAt(stagger.plan, Math.min(stagger.t, stagger.plan.duration))
    const [x, z, yaw] = stagger.start
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    return [x + frame.x * c + frame.z * s, z - frame.x * s + frame.z * c, yaw + frame.yaw]
  }

  /** One frame of a walker: what it does now, posed and drawn. */
  const stepWalker = (walker: Walker, dt: number): void => {
    const agent = walker.agent
    const clips = walker.clips
    const skeleton = clips.skeleton
    if (agent.reaction !== walker.drawn) {
      const was = walker.drawn
      startReaction(walker)
      if (!agent.reaction && was) startBlend(walker, BLEND_OUT)
    }
    const t0 = performance.now()
    let place: [number, number, number] = [agent.x, agent.z, agent.yaw]
    let grounded = false
    if (walker.pinned) {
      // held in a demo pose (the comparison prints)
      pure.samplePose(walker.pinned.compiled, walker.pinned.t, walker.shown)
      pure.poseSkeleton(skeleton, walker.shown, walker.posed)
      grounded = true
    } else if (walker.down) {
      // a fall: down at the plan's rate, the lie, the getting up; on its feet it stands where the getting up left it
      const down = walker.down
      down.t += dt
      const fall = downClipOf(clips, down.plan.down)
      const up = downClipOf(clips, down.plan.up)
      if (down.phase === 'fall' && down.t * down.plan.rate >= fall.animation.duration) {
        down.phase = 'lie'
        down.t = 0
      } else if (down.phase === 'lie' && down.t >= down.plan.lie) {
        down.phase = 'rise'
        down.t = 0
      }
      const at = down.phase === 'fall' ? { ...fall, t: Math.min(down.t * down.plan.rate, fall.animation.duration - 1e-6) } : down.phase === 'lie' ? { ...fall, t: fall.animation.duration - 1e-6 } : { ...up, t: Math.min(down.t, up.animation.duration - 1e-6) }
      pure.samplePose(at.compiled, at.t, walker.shown)
      if (down.phase === 'fall' && down.t < BLEND_IN) {
        const w = down.t / BLEND_IN
        for (let k = 3; k < walker.shown.length; k++) walker.shown[k] = down.from[k]! + (walker.shown[k]! - down.from[k]!) * w
        pure.poseSkeleton(skeleton, walker.shown, walker.posed)
      } else {
        pure.poseSkeleton(skeleton, walker.shown, walker.posed, false)
        pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, at.animation, at.t, walker.posed)
      }
      grounded = true
      if (down.phase === 'rise' && down.t >= up.animation.duration) {
        // where the getting up left the pelvis: the body stands there now
        const pelvis = skeleton.index.get('pelvis')! * 3
        const x = walker.posed.position[pelvis]! - skeleton.reference[pelvis]!
        const z = walker.posed.position[pelvis + 2]! - skeleton.reference[pelvis + 2]!
        const c = Math.cos(agent.yaw)
        const s = Math.sin(agent.yaw)
        const dx = x * c + z * s
        const dz = -x * s + z * c
        flow?.moveBy(agent.id, dx, dz)
        flow?.holdFor(agent.id, 0)
        // the clip's root goes into the place: the standing pose after it has none, and the body is drawn where it rose until the flow's body is there
        walker.shown[0] = 0
        walker.shown[2] = 0
        walker.carry = riseCarryOf(agent.x + dx, agent.z + dz, agent.x, agent.z)
        walker.down = null
        startBlend(walker, BLEND_OUT)
      }
    } else if (walker.stagger) {
      // a stumble: the steps' clip (once the worker sent it) from where the body stood, the arms open and the trunk back over it
      const stagger = walker.stagger
      stagger.t += dt
      const clip = clips.steps.get(stagger.key)
      if (clip) pure.samplePose(clip.compiled, Math.min(stagger.t, clip.plan.duration - 1e-6), walker.shown)
      else walker.shown.fill(0, 3)
      clips.layer.lay(walker.shown, stagger.recovery, stagger.t)
      place = clip ? steppingPlace(stagger) : [stagger.start[0], stagger.start[1], stagger.start[2]]
      if (stagger.fallback && clip && !stagger.moved && stagger.t >= stagger.plan.duration) {
        // the steps that stood for a fall end: the flow's body goes where they left it
        stagger.moved = true
        flow?.moveBy(agent.id, place[0] - agent.x, place[1] - agent.z)
      }
      if (agent.state !== 'stagger' && agent.state !== 'fall' && agent.state !== 'staring') {
        walker.stagger = null
        startBlend(walker, BLEND_OUT)
      } else if (stagger.t >= stagger.plan.duration && agent.state === 'staring') {
        // its feet under it again: it stands where the steps left it and stares
        place = [agent.x, agent.z, agent.yaw]
      }
    } else if (agent.state === 'staring' || agent.state === 'fall' || (agent.state === 'walking' && agent.cruise === 0)) {
      // standing, breathing (the rest pose); a body that does not walk at all (a queue, a pressed crowd) stands, it does not hold a stride
      walker.shown.fill(0, 3)
    } else {
      // walking: the walk at the speed the flow gives it (its cadence follows the speed), a jolt of the trunk laid over it
      const speed = Math.hypot(agent.vx, agent.vz)
      walker.phase = (walker.phase + (dt * speed) / Math.max(0.2, clips.walkSpeed)) % 1
      pure.samplePose(clips.walk, walker.phase * clips.walkDuration, walker.shown)
      const plan = agent.reaction?.stagger
      if (agent.state === 'twist' && plan?.twist) {
        // the jolt runs up the body, part after part (the pelvis first, the arms after, the head last: `bumpTwistLayersAt`)
        for (const { angles, weight } of pure.bumpTwistLayersAt(plan.twist, agent.held)) {
          const layer = layerPoseOf(clips, angles)
          for (let k = 3; k < walker.shown.length; k++) if (layer[k] !== 0) walker.shown[k] = walker.shown[k]! + layer[k]! * weight
        }
      }
      // asking passage it slips by with its shoulder turned (the flow's capsule is as thick as its chest then): its shoulders along its way, the chest square to it. The passage's step already
      // turns the body toward the side it slips to (it walks there at a slant); the chest turns the rest of the way, eased in and out over `SIDEWAYS_EASE` s
      walker.sideways = Math.max(0, Math.min(1, walker.sideways + (agent.passing > 0 ? dt : -dt) / SIDEWAYS_EASE))
      if (agent.passing > 0) {
        const way = Math.atan2(agent.goal[0] - agent.x, agent.goal[1] - agent.z)
        const slant = Math.atan2(Math.sin(agent.yaw - way), Math.cos(agent.yaw - way)) * DEG
        // the chest square to the way, on the side the body already turned to (the slip's side when it walks straight)
        const square = slant !== 0 ? Math.sign(slant) * 90 : agent.passSide * 90
        walker.sideTurn = Math.max(-pure.SIDEWAYS_TURN, Math.min(pure.SIDEWAYS_TURN, square - slant))
      }
      if (walker.sideways > 0 && walker.sideTurn !== 0) {
        // in tenths of the ease and whole degrees: the layer's poses are kept by their angles (`layerPoseOf`), a few of them, not one each frame
        const eased = Math.round(walker.sideways * walker.sideways * (3 - 2 * walker.sideways) * 10) / 10
        const layer = layerPoseOf(clips, pure.sidewaysAnglesOf(walker.sideTurn > 0 ? 1 : -1, eased, Math.round(Math.abs(walker.sideTurn) / 5) * 5))
        for (let k = 3; k < walker.shown.length; k++) if (layer[k] !== 0) walker.shown[k] = walker.shown[k]! + layer[k]!
      }
    }
    // down, stumbling or standing: no shoulder turned (the next passage turns it again from nothing)
    if (agent.state !== 'walking' && agent.state !== 'twist') walker.sideways = 0
    if (!grounded && !walker.stagger && agent.after?.gesture) {
      // what it does after the bump (stop and complain, glance back walking, apologise): the gesture's angles laid over the pose
      const after = agent.after
      const other = agent.lookAt === 'player' ? options.player() : agent.lookAt !== null ? flow?.agents[agent.lookAt] : null
      const gap = other ? Math.hypot(other.x - agent.x, other.z - agent.z) - agent.kind.radius - ('kind' in other ? other.kind.radius : other.radius) : Infinity
      const layer = pure.ground.declaredPoseInto(skeleton, pure.afterGestureAt(after.gesture!, after.side, after.t, after.seconds, undefined, gap), clips.gestureLayer)
      for (let k = 3; k < walker.shown.length; k++) if (layer[k] !== 0) walker.shown[k] = walker.shown[k]! + layer[k]!
    }
    if (!grounded) {
      // the blend from the pose it had into this state
      if (walker.blend < walker.blendFor) {
        walker.blend += dt
        const w = Math.min(1, walker.blend / walker.blendFor)
        const e = w * w * (3 - 2 * w)
        for (let k = 3; k < walker.shown.length; k++) walker.shown[k] = walker.from[k]! + (walker.shown[k]! - walker.from[k]!) * e
      }
      // the look at the one who bumped it: the head first, the trunk helping past the neck's range
      const target = agent.lookAt === 'player' ? options.player() : agent.lookAt !== null ? flow?.agents[agent.lookAt] : null
      let wantYaw = 0
      // the head turns to the other late (the shoulder bump: the chest first, then the head)
      if (target && agent.look > 0 && (!agent.reaction || agent.held >= (flow?.bumpRules ?? pure.BUMP_RULES).headDelay)) {
        const bearing = Math.atan2(target.x - place[0], target.z - place[1])
        wantYaw = Math.atan2(Math.sin(bearing - place[2]), Math.cos(bearing - place[2])) * DEG
      }
      stepGaze(walker.gaze, { yaw: wantYaw, pitch: LOOK_PITCH }, dt)
      if (Math.abs(walker.gaze.yaw) > 0.5) walker.head = pure.applyGazeToward(skeleton, walker.shown, lookWanted(clips.range, walker.gaze.yaw, walker.gaze.pitch)).yaw
      else walker.head = 0
      pure.poseSkeleton(skeleton, walker.shown, walker.posed)
    }
    // the frame it rose in is still drawn in the getting up's last pose (its root in it): the carry starts with the next
    if (walker.carry && !grounded) {
      const carried = walker.stagger || walker.down ? null : carriedPlace(walker.carry, agent.x, agent.z, dt)
      if (carried) place = [carried[0], carried[1], place[2]]
      else walker.carry = null
    }
    const t1 = performance.now()
    walker.place.x = place[0]
    walker.place.z = place[1]
    walker.place.yaw = place[2]
    const mannequin = walker.mannequin
    if (mannequin) {
      mannequin.root.position.set(place[0], 0, place[1])
      mannequin.root.rotation.y = place[2]
      mannequin.apply(walker.posed, inhaleAt(clock + walker.breath))
    }
    if (walker.gpu && crowd) crowd.set(walker.gpu, walker.posed, walker.place)
    if (mannequin || walker.gpu) drawn++
    // a body down takes the floor it is drawn on: the flow's walkers step round that (`lieAt`)
    if (walker.down && flow) flow.lieAt(agent.id, drawnFootprintOf(skeleton, walker.posed.position, walker.place, flow.numbers.lyingRadius))
    const t2 = performance.now()
    poseMs += t1 - t0
    applyMs += t2 - t1
    walker.state = walker.down ? `down:${walker.down.phase}` : walker.stagger ? 'stagger' : agent.state
  }

  /** A walker bumped the player: the player takes its push (`pushPlayer`), the way it was thrown in the world. */
  const playerBumped = (bump: PedestrianBump): void => {
    const reaction = bump.bump.b
    const length = Math.hypot(reaction.kick[0], reaction.kick[1])
    if (length < 1e-9) return
    // how long its stumble lasts is the room's (the steps' plan): it tells it as it takes the push
    let stumbleSeconds = 1
    const kind = options.pushPlayer({ took: (seconds) => { stumbleSeconds = seconds }, away: [reaction.kick[0] / length, reaction.kick[1] / length], energy: reaction.request.energy, cause: 'bump', spin: reaction.request.spin, balance: reaction.request.balance, give: reaction.request.give, flowKind: reaction.outcome.kind })
    // what the player did (its own stance may say more than the flow's read) is what it throws on the others
    if (kind === 'fall' || kind === 'stagger') {
      const generation = bump.chain?.generation ?? 0
      const fall = pure.topplingOf({ ...reaction, outcome: { ...reaction.outcome, kind } }, stumbleSeconds, undefined, generation)
      const place = options.player()
      playerThrown = fall && place ? { fall, since: clock, from: [place.x, place.z], generation } : null
    }
  }

  /** Where the walker's pelvis is drawn in the world (the posed skeleton turned by its yaw and set at its place). */
  const drawnPelvisOf = (walker: Walker): [number, number, number] => {
    const pelvis = walker.clips.skeleton.index.get('pelvis')! * 3
    const x = walker.posed.position[pelvis]!
    const z = walker.posed.position[pelvis + 2]!
    const c = Math.cos(walker.place.yaw)
    const s = Math.sin(walker.place.yaw)
    return [walker.place.x + x * c + z * s, walker.posed.position[pelvis + 1]!, walker.place.z - x * s + z * c]
  }

  const clear = (): void => {
    for (const walker of walkers) {
      if (!walker.mannequin) continue
      walker.mannequin.root.parent?.remove(walker.mannequin.root)
      walker.mannequin.dispose()
    }
    crowd?.dispose()
    crowd = null
    walkers = []
    queue = []
    floor?.dispose()
    floor = null
    flow?.dispose()
    flow = null
    bumps.length = 0
    for (const resolve of waiters.splice(0)) resolve()
  }

  const timing = (): StreetTiming => {
    const sorted = [...stepTimes].sort((a, b) => a - b)
    const per = frames > 0 ? 1 / frames : 0
    return {
      frames,
      flowMs: flowMs * per,
      physicsMs: physicsMs * per,
      poseMs: poseMs * per,
      applyMs: applyMs * per,
      poseMsPerBody: drawn > 0 ? poseMs / drawn : 0,
      applyMsPerBody: drawn > 0 ? applyMs / drawn : 0,
      stepMs: sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0,
      stepP95: sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]! : 0,
      seconds: windowSeconds,
      clips: windowClips,
      clipsPerSecond: windowSeconds > 0 ? windowClips / windowSeconds : 0,
    }
  }
  const resetTiming = (): void => {
    frames = 0
    flowMs = poseMs = applyMs = physicsMs = 0
    drawn = 0
    windowSeconds = 0
    windowClips = 0
    stepTimes = []
  }

  const street: MannequinStreet = {
    get active() {
      return active
    },
    pick(value, entered) {
      const pressed = value === STREET_DENSE
      const count = pressed ? 36 : Number(value)
      if (!(count > 0)) return street.stop()
      const play = options.play
      if (play) {
        if (play.active) play.exit()
        play.enter(undefined, { crowd: false })
        entered()
      }
      street.start(count, { seed: 1, ...(pressed ? { pressed } : {}) })
    },
    start(count, startOptions = {}) {
      clear()
      drawing = startOptions.drawing ?? options.drawing ?? 'gpu'
      showing = drawing === 'rich' ? 'rich' : 'gpu'
      const player = options.player()
      const centre = startOptions.centre ?? (player ? ([player.x + Math.sin(player.yaw) * 6, player.z + Math.cos(player.yaw) * 6] as const) : ([0, 6] as const))
      const length = startOptions.length ?? 20
      const width = startOptions.width ?? 7
      // the walkers walk in the host's physics (game-crowd's flow: capsules of the engine); a host without it gets no street
      const loop = options.physics()
      if (!loop) return
      const crowd = startOptions.pressed ? pressedCrowd({ seed: startOptions.seed ?? 1 }) : null
      const behaviour = crowd?.behaviour ?? options.behaviour
      flow = createPedestrianFlow({ seed: startOptions.seed ?? 1, count, kinds, ...(behaviour ? { behaviour } : {}), ...(crowd ? { numbers: crowd.numbers } : {}), street: { centre, length, width }, physics: { loop } })
      active = true
      clock = 0
      falls = 0
      playerThrown = null
      // the street as the kit lays it (game-kit-scene's bare stretch: game-urban's asphalt and the kerbs of `attachStreet`), the kerb stones just outside the walkers' band
      const scene = options.scene()
      if (scene && options.ground) floor = options.ground({ THREE: options.THREE(), scene, frame: { x0: centre[0] - length / 2, x1: centre[0] + length / 2, axisZ: centre[1], halfRoad: width / 2 }, seed: startOptions.seed ?? 1, roadColor: 0x9a968c })
      kindCounts = new Map()
      walkers = flow.agents.map((agent, index): Walker => {
        const body = bodyOf(agent.kind)
        const skeleton = options.skeletonOf(body)
        const clips = clipsOf(skeleton)
        const byHair = kindCounts.get(skeleton) ?? new Map<string, number>()
        kindCounts.set(skeleton, byHair)
        const hair = defaultHairOf(body)
        byHair.set(hair, (byHair.get(hair) ?? 0) + 1)
        return {
          agent,
          body,
          clips,
          mannequin: null,
          richCalls: 0,
          gpu: null,
          pinned: null,
          place: { x: agent.x, z: agent.z, yaw: agent.yaw },
          pose: pure.createPose(skeleton),
          shown: pure.createPose(skeleton),
          posed: pure.createPosedSkeleton(skeleton),
          phase: (index * 0.618) % 1,
          breath: index * 0.37,
          gaze: newGaze(),
          head: 0,
          drawn: null,
          stagger: null,
          down: null,
          carry: null,
          from: pure.createPose(skeleton),
          blend: 1,
          blendFor: 1,
          state: 'walking',
          sideways: 0,
          sideTurn: 0,
        }
      })
      queue = [...walkers]
      resetTiming()
    },
    stop() {
      active = false
      clear()
    },
    step(dt) {
      if (!active || !flow) return
      const begin = performance.now()
      clock += dt
      // one rich body built a frame (a mannequin takes some hundred milliseconds); the bodies on the GPU whose kind is baked (the others wait for their bake, off the frame)
      const waiting: Walker[] = []
      for (let next = queue.shift(); next; next = queue.shift()) {
        const built = build(next)
        if (built === 'wait') waiting.push(next)
        if (built === 'rich') break
      }
      queue.unshift(...waiting)
      settle()
      // the player among the walkers: its place and speed this frame
      const player = options.player()
      if (player) {
        playerSpeed.step(player.x, player.z, dt)
        flow.setExternal({ x: player.x, z: player.z, vx: playerSpeed.velocity[0], vz: playerSpeed.velocity[1], yaw: player.yaw, mass: player.mass, radius: player.radius, skin: PLAYER_SKIN, impact: playerSpeed.impact, ...(playerThrown && clock - playerThrown.since < playerThrown.fall.seconds ? { toppling: { fall: playerThrown.fall, at: clock - playerThrown.since, from: playerThrown.from, generation: playerThrown.generation } } : {}) })
      } else flow.setExternal(null)
      const f0 = performance.now()
      const made = flow.step(dt)
      flowMs += performance.now() - f0 + flow.frameMs
      physicsMs += options.physics()?.frame.stepMs ?? 0
      for (const bump of made) {
        const a = bump.bump.a.outcome.kind
        const b = bump.bump.b.outcome.kind
        bumps.push({ time: bump.time, a: bump.a, b: bump.b, kinds: [a, b], energies: [bump.bump.a.request.energy, bump.bump.b.request.energy], closing: bump.bump.closing, chain: bump.chain?.generation ?? 0 })
        if (bumps.length > 200) bumps.shift()
        // the walkers the player's own fall threw are the player's doing: it takes nothing from them
        if (bump.b === 'player' && bump.chain?.from !== 'player') playerBumped(bump)
      }
      for (const walker of walkers) stepWalker(walker, dt)
      if (crowd) {
        const c0 = performance.now()
        crowd.commit()
        applyMs += performance.now() - c0
        if (!crowd.supported) fallBackToRich()
      }
      frames++
      windowSeconds += dt
      stepTimes.push(performance.now() - begin)
      if (stepTimes.length > 4000) stepTimes.shift()
    },
    ready: () => (queue.length === 0 && clipsDone >= clipsAsked ? Promise.resolve() : new Promise<void>((resolve) => waiters.push(resolve))),
    get flow() {
      return flow
    },
    get street() {
      return flow?.street ?? null
    },
    get stats() {
      return {
        count: walkers.length,
        built: walkers.filter((walker) => walker.mannequin || walker.gpu).length,
        flow: flow ? { ...flow.stats } : null,
        time: flow?.time ?? 0,
        bumps: bumps.map((bump) => ({ ...bump })),
        timing: timing(),
        clipsAsked,
        clipsDone,
        drawing,
        bodyDrawCalls: (crowd?.drawCalls ?? 0) + (drawing === 'gpu' || showing === 'gpu' ? 0 : walkers.reduce((sum, walker) => sum + (walker.mannequin ? walker.richCalls : 0), 0)),
        gpu: crowd?.kinds ?? [],
      }
    },
    strike(blow) {
      if (!flow) return null
      const standing = flow.agents.filter((agent) => agent.state !== 'fall')
      const hit = standing[facingIndexOf(blow.player, standing, blow.reach, blow.angle)]
      if (!hit) return null
      const { player, reach: _reach, angle: _angle, ...force } = blow
      return { id: hit.id, kind: flow.strike(hit.id, { ...force, from: [player.x, player.z] }) }
    },
    showDrawing(which) {
      if (drawing !== 'both') return
      showing = which
      for (const walker of walkers) if (walker.mannequin) walker.mannequin.root.visible = which === 'rich'
      crowd?.setVisible(which === 'gpu')
    },
    warm() {
      if ((options.drawing ?? 'gpu') === 'rich') return Promise.resolve()
      const THREE = options.THREE()
      const baking = new Map<string, Promise<void>>()
      for (const kind of kinds) {
        const body = bodyOf(kind)
        const skeleton = options.skeletonOf(body)
        const animation = options.animationOf(skeleton, 'walk')
        if (!animation) continue
        const look = { hair: defaultHairOf(body), extra: [pure.compileSequence(skeleton, animation)] }
        const key = `${body.id}|${look.hair}`
        if (!baking.has(key)) baking.set(key, bakeOf(THREE, skeleton, look, { solve: options.solve }).done)
      }
      return Promise.all(baking.values()).then(() => undefined)
    },
    pin(id, pose) {
      const walker = walkers[id]
      if (!walker) return
      const sequence = pose ? pure.DEMO_SEQUENCES.find((s) => s.id === pose.clip) : undefined
      walker.pinned = pose && sequence ? { compiled: pure.compileSequence(walker.clips.skeleton, sequence), t: pose.t } : null
    },
    resetTiming,
    walker(id) {
      const walker = walkers[id]
      if (!walker) return null
      const built = walker.mannequin !== null || walker.gpu !== null
      return {
        x: built ? walker.place.x : walker.agent.x,
        z: built ? walker.place.z : walker.agent.z,
        yaw: built ? walker.place.yaw : walker.agent.yaw,
        state: walker.state,
        head: walker.head,
        lookAt: walker.agent.look > 0 ? walker.agent.lookAt : null,
        reaction: walker.agent.reaction?.outcome.kind ?? null,
        sideways: walker.sideways * Math.sign(walker.sideTurn),
        built,
        down: walker.down ? `${walker.down.plan.down}:${walker.down.phase}` : null,
        // the clip it gets up with (firm, or one leg after the other: `mannequin-fall-rise.ts`)
        rise: walker.down ? walker.down.plan.up : null,
        pose: walker.shown,
        pelvis: drawnPelvisOf(walker),
      }
    },
  }
  return street
}
