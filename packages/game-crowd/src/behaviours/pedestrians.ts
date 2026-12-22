import { skeleton as pure } from '@adatechnology/game-characters'
import type { BodyId, CharacterId, Layer, PhysicsLoop } from '@adatechnology/game-physics'

import { CROWD_DEFAULTS } from '../crowd'
import { createRng } from '../rng'
import { BLOW_RULES, knockoutChanceOf } from './blows'
import type { BlowRules, BlowZone } from './blows'
import { AFTERMATH_RULES, aftermathOf, apologyOf, temperOf } from './aftermath'
import type { AftermathPlan, AftermathRules } from './aftermath'
import { TRIP_CHANCE, downHeightAt, footprintPointsInto, keepOff, lyingAlong, nearestOnFootprintInto, tripChanceOf } from './lying'
import type { LyingFootprint } from './lying'
import { createContactLatch, facesWithin } from './contact'

/**
 * People walking a street (owner, 2026-12-20: "o teste de esbarrões poderia ser feito em um cenário de várias pessoas caminhando"): N walkers crossing a stretch of pavement each to a destination
 * of its own, looking ahead and stepping round each other, and now and then failing to (a walker looking at its phone, one coming from behind it): the bodies that touch bump
 * (`skeleton.bumpOf` of game-characters: the jolt, the stumble or the fall of each, the one who bumps included), the one bumped looks at the other and, now and then, stops and stares.
 * Seeded, no drawing: the same seed gives the same walks and the same bumps at any frame rate. The bodies walk in the engine (`physics.loop` of game-physics, CLAUDE.md §1, regra 12): each is a
 * walking capsule (`createCharacter`, shadow on the `character` layer, so walkers, the player and the props stop one another), the flow decides the velocity each one wants (the steering is
 * this file's, pure) and hands it to `moveCharacter` in the loop's `actors` phase; the engine moves it, keeps it out of the others and of the world, and the flow reads where it went.
 *
 * What the crowd already had and is reused: the separation of the horde (`CROWD_DEFAULTS.numbers.separation` and `separationPush`, the rule of `crowd.update`: neighbours closer than
 * `separation x (build_i + build_j) x sqrt(1.6)` push each other apart) and the seeded stream (`createRng`). What the horde's update does not do and is made here: walking to a destination
 * (its wander re-rolls the target 1 % of the frames and pauses), looking ahead at where the others will be (the time and distance of closest approach) and the lapses of attention that make the
 * avoidance fail.
 *
 * The point of extension (owner: "temos as hordas e os tipos de zumbis... e tbm tem os grupos de pessoas correria"): the flow never names a body or a behaviour. `kinds` are the bodies (mass,
 * shoulder width, speeds; the drawing maps a kind to a body: a person today, an undead type tomorrow) and `behaviour` is what each one wants (`goalOf`, `speedOf`, whether it `anticipates`):
 * `WALKERS` is the street's; a horde is a behaviour whose goal is the target and that does not step round anyone, a rush (correria) one whose speed is a run and whose goal is away from the
 * danger. The bumps, the reactions and the counts stay the same for all of them.
 */

/** The stretch of street the walkers cross: its centre (world x and z) and its size along x (`length`) and z (`width`), metres. */
export type StreetLayout = { readonly centre: readonly [number, number]; readonly length: number; readonly width: number }

/** A kind of body in the flow: its id (the drawing's), mass (kg), half the width of its shoulders (m: the contact), its walking speed range (m/s) and its share of the flow. */
export type PedestrianKind = { readonly id: string; readonly mass: number; readonly radius: number; readonly speed: readonly [number, number]; readonly share: number }

/** What a body in the flow is doing: walking, held by a bump's reaction (`twist`, `stagger`, `fall`), staring at whoever bumped it. */
export type PedestrianState = 'walking' | 'twist' | 'stagger' | 'fall' | 'staring'

/** One body of the flow, as the drawing reads it. */
export type Pedestrian = {
  readonly id: number
  readonly kind: PedestrianKind
  x: number
  z: number
  vx: number
  vz: number
  /** Where it faces (radians: its front is (sin yaw, cos yaw)). */
  yaw: number
  /** Its own walking speed (m/s) and the destination it walks to. */
  cruise: number
  goal: [number, number]
  state: PedestrianState
  /** Seconds left of its state (0 walking). */
  hold: number
  /** Seconds into its state. */
  held: number
  /** The bump it is reacting to (null walking). */
  reaction: PedestrianReaction | null
  /** Seconds left looking at a body (`lookAt`: an agent's id or `'player'`), 0 looking ahead. */
  look: number
  lookAt: number | 'player' | null
  /** Seconds left it is distracted (it does not look ahead) and seconds until it rolls again. */
  distracted: number
  nextRoll: number
  /** Where the steps of a stumble leave it (world metres), added when the stumble ends. */
  shift: [number, number]
  /** Its temperament, 0 (calm) to 1 (irritable): stable (`aftermath.temperOf`). */
  readonly temper: number
  /** What it does once its reaction is over (`aftermath.ts`), waiting (`pending`) and playing (`after`: the gesture at `t` s of its `seconds`, the other body on `side`, +1 its left). */
  pending: AftermathPlan | null
  after: { readonly kind: AftermathPlan['kind']; readonly gesture: AftermathPlan['gesture']; readonly seconds: number; readonly side: 1 | -1; t: number } | null
}

/** A complaint (the event for the audio and the dialogue: no voice here): who (`id`) complains about whom (`with`), what it does, and when (flow time). */
export type PedestrianComplaint = { readonly time: number; readonly id: number; readonly with: number | 'player'; readonly kind: 'stop' | 'complain-walk'; readonly energy: number }

/** A bump's reaction of one body: the outcome and the request of `skeleton.bumpOf` (`fallOf`, `staggerOf` read it), the plan of a stumble or a jolt, and who it met. */
export type PedestrianReaction = {
  readonly with: number | 'player'
  readonly outcome: pure.BumpOutcome
  readonly request: pure.BumpReaction['request']
  readonly stagger: pure.StaggerPlan | null
  /** A blow's fall (`PedestrianFlow.strike`): the body goes down limp, as a knockout does, not as a shove does (its arms by the body, the knees giving first). */
  readonly limp?: boolean
}

/** A body outside the flow it walks among (the player): where it is, how fast it goes, where it faces, its mass and shoulders, and whether it sees what is ahead. */
export type FlowExternal = {
  readonly x: number
  readonly z: number
  readonly vx: number
  readonly vz: number
  readonly yaw: number
  readonly mass: number
  readonly radius: number
  /**
   * How far beyond the two radii the host's capsule rests from a walker's (metres), when it is not the walkers' own 2 cm: the engine keeps capsules a skin apart, and a touch is read at the skin
   * and 2 mm (`touch`), so a body whose capsule rests farther would never touch. The street room measures the player's at 2.8 to 3.4 cm (0.558 to 0.564 m between axes, radii 0.23 and 0.3).
   */
  readonly skin?: number
  /** The velocity the body arrived at the contact with, when it is not the one it has now (a runner stopped by the capsule in the same frame): read by the bump only, never by the steering. */
  readonly impact?: readonly [number, number]
  /** The body is going down or stumbling (a toppling the host reads from its own fall: `pure.topplingOf`) and how long ago it began (seconds): its trunk then takes space beyond where it began (`from`: the model carries the body along, a host that moves it too is not counted twice) and falls on whoever is there, as a walker's does; `generation` is how many bodies the push went through to reach it (0 by default). The same `fall` object for the whole fall. */
  readonly toppling?: { readonly fall: pure.Toppling; readonly at: number; readonly from: readonly [number, number]; readonly generation?: number }
}

/** A bump of the flow: when (seconds of flow time), the two bodies (`b` may be the player), where they touched, and what it did to each. */
export type PedestrianBump = {
  readonly time: number
  readonly a: number
  readonly b: number | 'player'
  readonly at: readonly [number, number]
  readonly bump: pure.Bump
  /** Set when the bump is a body thrown by another one falling on this one (not a meeting of two walkers): who threw it (`a`, or the player when `b` is `'player'` and `a` the one hit) and how many bodies the push went through (1 the first one hit by a body that was itself hit by a walker or the player). */
  readonly chain?: { readonly from: number | 'player'; readonly generation: number }
}

/** What each body of a flow wants: the next destination of a body that reached its own, the speed it walks at, and whether it looks ahead and steps round the others. */
export type PedestrianBehaviour = {
  readonly id: string
  goalOf(agent: Pedestrian, street: StreetLayout, random: () => number): [number, number]
  speedOf(kind: PedestrianKind, random: () => number): number
  /** Where body `id` starts, when the scenario lays the bodies out (a queue, a cluster) instead of the flow drawing a free place for each. */
  startOf?(id: number, street: StreetLayout): readonly [number, number]
  readonly anticipates: boolean
}

/** The numbers of the flow (CHOSEN, except the separation: the crowd's). */
export type PedestrianNumbers = {
  /** The flow's step (seconds): how often it decides, rounded to a whole number of the engine's fixed steps. */
  readonly step: number
  /** How far ahead a walker looks (seconds of closest approach) and how far (metres), within its field of view (degrees each side of its front). */
  readonly horizon: number
  readonly sight: number
  readonly fieldOfView: number
  /** The room it keeps when it steps round another (metres beyond the two shoulders) and how hard it turns away (share of its speed at a contact predicted now). */
  readonly clearance: number
  readonly avoid: number
  /** Every `attentionEvery` seconds (a range) a walker may be distracted (chance) for `distracted` seconds (a range): it then does not look ahead. */
  readonly attentionEvery: readonly [number, number]
  readonly distractedChance: number
  readonly distracted: readonly [number, number]
  /** How fast the velocity follows the wanted one (1/s) and how fast a body turns to where it goes (rad/s). */
  readonly follow: number
  readonly turnRate: number
  /** The crowd's separation (`CROWD_DEFAULTS.numbers`): the radius of a body of build 1 and the push. */
  readonly separation: number
  readonly separationPush: number
  /** A destination is reached within this (metres); destinations are this far inside the street's edges. */
  readonly arrive: number
  readonly inset: number
  /** Seconds a pair that bumped does not bump again (they are still touching). */
  readonly pairCooldown: number
  /** A pair that touched is touching until its shoulders are this far apart again (metres): bodies pressed together bump once, not every step. */
  readonly releaseGap: number
  /** Seconds a fall holds a body (down, lying, getting up: the shove's fall clips, about 0.5 + `SHOVE_LIE` + 3) when the drawing does not say. */
  readonly downSeconds: number
  /** How near (m, beyond the shoulders touching) a body in the way it was thrown leaves a stumbling body no room for its steps (`packed`); 0 (the default) turns the rule off, and the chain's pressed body (`ChainRules.pressedAbsorb`, `pressedBase`) with it: a street of walkers falls where it stumbled before; a pressed crowd sets it (the room's `dense` street, 0.15: the arms and the clothes between two bodies). */
  readonly crowdedGap: number
  /** The engine's capsule of a body: its height (metres, its radius the kind's shoulders) and the most force it pushes a loose thing with (N, `CharacterDesc.strength`). */
  readonly height: number
  readonly strength: number
  /**
   * Shoulders this close (metres beyond the two radii) touch: the engine keeps two capsules its skin apart (Jolt's character padding, 2 cm) and never inside each other, so a pair pressed
   * together stands at the skin; 2 mm over it. Wider counts the brushes of two walkers sliding past each other as bumps (5 cm doubled the bumps of seed 1 and left no stumble).
   */
  readonly touch: number
  /**
   * The separation (the crowd's push away from a close body) does not work against a body that comes at a walker faster than a walk (owner, 2026-12-21: "quando corro e esbarro de costas não tem
   * interação"): the walker has no time to step out of a runner's way, yet the push made it hurry ahead and sidestep, and the runner slid off its capsule without touching it. The push of the body from
   * outside fades from full at `separationFades[0]` m/s of closing to none at `separationFades[1]`.
   */
  readonly separationFades: readonly [number, number]
  /**
   * A walker that has gone less than `stuckSpeed` m/s (by where the engine has it) for `stuckAfter` seconds with somewhere to go (owner, 2026-12-21: "tem um momento que meu personagem trava
   * outros": five walkers lined up behind and beside a player, none passing) is held by the others' steering, not by what it wants: it asks passage for `passageFor` s, steps to the side with the
   * more room (the kerb and the bodies there counted) at 0.7 of its pace with 0.5 ahead, and the separation does not answer it, so it passes with a light brush instead of waiting. It may ask again
   * after `passageCooldown` s. Chosen: 0.7 s is longer than any dodge takes (a street 2.8 m wide with the player in the middle: held 4 walkers for up to 5.2 s without it, none over 1.4 s with it).
   * `Infinity` turns it off.
   */
  readonly stuckAfter: number
  readonly stuckSpeed: number
  /** A passage lasts this long (seconds) and a body that has made one does not ask another for `passageCooldown` s: a jam is a rare thing to get out of, not a way to walk through the others. */
  readonly passageFor: number
  readonly passageCooldown: number
  /** A body moved by the flow (a stumble's steps ended, `moveBy`) walks there in the engine at most this fast (m/s), never through what is in the way, for at most `shiftSeconds`. */
  readonly shiftSpeed: number
  readonly shiftSeconds: number
  /** How loose a body's trunk is at a contact (`BumpBody.give` of game-characters), drawn evenly between the two from the flow's seed for each body of each contact (chosen). */
  readonly give: readonly [number, number]
  /**
   * A body down takes the floor it lies on (`lying.ts`): when the host does not say where it lies (`PedestrianFlow.lieAt`), from `lyingBack` metres behind where it stood to `lyingAhead` past it along
   * the way it was thrown, `lyingRadius` thick (CHOSEN: a 1.7 m body lies about 1.6 m long, its hips near where its feet were; half the depth of a trunk). The walkers look ahead at points of it
   * `lyingLook` metres apart, and one that comes up against it trips with the horde's chance (`tripChance` at 1.4 m/s): a misstep forward (`tripEnergy` of its speed over the shove's full one).
   * `lyingFloor` says whether a body down takes the floor at all (default true); false is the flow before 2026-12-21 (a body down was the ball of its shoulders where it stood, walked over by the others).
   */
  readonly lyingFloor: boolean
  readonly lyingBack: number
  readonly lyingAhead: number
  readonly lyingRadius: number
  readonly lyingLook: number
  readonly tripChance: number
  readonly tripEnergy: number
  /**
   * The highest step a walker's capsule climbs (m, `CharacterDesc.stepHeight`): over a kerb (0.15), under a body lying on the floor (twice `lyingRadius`, 0.36), which the engine has as a body of
   * the `character` layer while it is down (the walkers' capsules meet it: a walker pressed by another against a body down stops there instead of going into it). Without `lyingFloor` the engine's own (0.4).
   * The engine has one step per capsule, not per thing met: with `lyingFloor` anything from 0.25 to 0.4 m is a wall to a walker too (game-urban's kerb is 0.12, a stair's riser 0.18: no piece of
   * the street is that high; `tests/pedestrian-lying.test.ts`, a 0.20 m step climbed and a 0.36 m one not).
   */
  readonly stepHeight: number
}

/** The grid (metres) a host's footprint of a body down is kept on (`PedestrianFlow.lieAt`): a centimetre is below anything a walker steps round, above the drift of a pose read between frames. */
const LIE_GRID = 0.01
/**
 * How much the length or the height of a body down (metres) changes before the engine's box of it is made again (an engine's shape does not grow): it goes from standing to lying as it falls, 0.4
 * to 1.5 m long and 1.7 to 0.36 m high. CHOSEN: 5 cm short at each end at most, under the 8 cm a walker may go into a body down (`tests/pedestrian-lying.test.ts`).
 */
const CORPSE_TOLERANCE = 0.1
/**
 * How fast the ends of a body down's box go to where the host says they are (m/s). A host answers once a frame: with a slow frame the heels of a falling body come 25 to 30 cm further back at once,
 * and a box made there passed over the middle of a player down on the floor and held it between two bodies (2026-12-22); going there it pushes it. CHOSEN: the fastest the heels of a fall go (0.13 m a step of 1/60 s): at 60 frames a second the box is where the body is drawn.
 */
const CORPSE_SPEED = 8
/**
 * The body from outside thrown down over a body down is not lifted as that one gets up (2026-12-22: it rose to 1.7 m and stayed there): it slides off, at `TIP_SPEED` (m/s), to the nearest free floor,
 * and the box under it neither moves nor grows meanwhile. The floor is looked for again every `TIP_LOOK` seconds, in `TIP_WAYS` ways, `TIP_STRIDE` to `TIP_FAR` metres off. CHOSEN: slower than a
 * walk, off a body 0.36 m wide in under half a second. One that walks against it (the player running over the bodies) is thrown off harder by `TIP_HARDER` (m/s²), up to over its run (`TIP_FASTEST`);
 * the body under it waits to get up meanwhile (`PedestrianFlow.pinned`), `TIP_WAIT` seconds a fall at most: nobody holds it down for good.
 */
const TIP_SPEED = 1
const TIP_HARDER = 6
const TIP_FASTEST = 8
const TIP_WAIT = 2
const TIP_LOOK = 0.25
const TIP_WAYS = 16
const TIP_STRIDE = 0.15
const TIP_FAR = 1.8
/** The ball (m) that must fit on the floor for it to be free, and the smaller one that must pass over what is down on the way there. */
const TIP_FIT = 0.2
const TIP_PASS = 0.12
/** How much higher (m) a body is than its box before it is growing (under `CORPSE_TOLERANCE`, which makes the box again), the half height of the slab over the box where someone on it is, and how high over it only someone standing is. */
const TIP_RISE = 0.02
const TIP_REACH = 0.05
const TIP_STANDING = 0.9
const TIP_SOLID: readonly Layer[] = ['static', 'debris', 'prop', 'vehicle', 'character']
const NO_SPIN = [0, 0, 0] as const
/** Feet this far (m) over the highest step a walker climbs (`stepHeight`) are on a body down, not on a kerb. */
const ABOVE_STEP = 0.02
/** A walker on a body down is on it this far (m) past its rounded footprint: the corner of the box (0.41 of its half width). */
const ON_CORNER = 0.08
const onGrid = (v: number): number => Math.round(v / LIE_GRID) * LIE_GRID
const quantized = (footprint: LyingFootprint): LyingFootprint => ({ from: [onGrid(footprint.from[0]), onGrid(footprint.from[1])], to: [onGrid(footprint.to[0]), onGrid(footprint.to[1])], radius: footprint.radius, ...(footprint.height === undefined ? {} : { height: footprint.height }) })

/** The player sees a walker coming within this angle of its front (radians): it braces for the bump (`BumpBody.prepared`). */
export const PLAYER_SEES = Math.PI / 3

export const PEDESTRIAN_DEFAULTS: PedestrianNumbers = Object.freeze({
  step: 1 / 30,
  horizon: 2.4,
  sight: 6,
  fieldOfView: 100,
  clearance: 0.25,
  avoid: 1.2,
  attentionEvery: Object.freeze([3, 7] as const),
  distractedChance: 0.3,
  distracted: Object.freeze([1.5, 4] as const),
  follow: 4,
  turnRate: 4,
  separation: CROWD_DEFAULTS.numbers.separation,
  separationPush: CROWD_DEFAULTS.numbers.separationPush,
  arrive: 0.7,
  inset: 0.5,
  pairCooldown: 1.5,
  releaseGap: 0.12,
  downSeconds: 4.5,
  crowdedGap: 0,
  height: 1.7,
  strength: 400,
  touch: 0.022,
  separationFades: Object.freeze([1.2, 2.2] as const),
  stuckAfter: 0.7,
  stuckSpeed: 0.1,
  passageFor: 1.2,
  passageCooldown: 2,
  shiftSpeed: 3,
  shiftSeconds: 0.6,
  give: Object.freeze([0.35, 1] as const),
  lyingFloor: true,
  lyingBack: 0.6,
  lyingAhead: 1,
  lyingRadius: 0.18,
  lyingLook: 0.35,
  tripChance: TRIP_CHANCE,
  tripEnergy: 0.12,
  stepHeight: 0.25,
})

/** The street's kinds when none are given: adults of a typical spread (mass, shoulders: half the breadth over the hanging arms, ~0.25 m (the arms of two bodies passing side by side do not overlap); walking 1.1 to 1.6 m/s, the usual range of free walking). */
export const STREET_KINDS: readonly PedestrianKind[] = Object.freeze([
  Object.freeze({ id: 'average_m', mass: 78, radius: 0.25, speed: Object.freeze([1.2, 1.6] as const), share: 0.3 }),
  Object.freeze({ id: 'average_f', mass: 63, radius: 0.23, speed: Object.freeze([1.15, 1.5] as const), share: 0.3 }),
  Object.freeze({ id: 'full_m', mass: 98, radius: 0.27, speed: Object.freeze([1.05, 1.4] as const), share: 0.15 }),
  Object.freeze({ id: 'thin_f', mass: 52, radius: 0.22, speed: Object.freeze([1.2, 1.6] as const), share: 0.15 }),
  Object.freeze({ id: 'elder_m', mass: 72, radius: 0.24, speed: Object.freeze([0.9, 1.2] as const), share: 0.1 }),
])

/** A body turned by its getting up walks once it is within this of its way (rad); until then it turns where it stands. */
const WALK_AFTER_TURN = Math.PI / 3
const EDGES = ['west', 'east', 'south', 'north'] as const
type Edge = (typeof EDGES)[number]
const edgeOf = (street: StreetLayout, x: number, z: number): Edge => {
  const dx = (x - street.centre[0]) / (street.length / 2)
  const dz = (z - street.centre[1]) / (street.width / 2)
  return Math.abs(dx) >= Math.abs(dz) ? (dx < 0 ? 'west' : 'east') : dz < 0 ? 'south' : 'north'
}

/** The street's walkers: each walks to a point on another edge of the street than the one it is nearest (so the ways cross: along it, across it and on the diagonals), at its own speed. */
export const WALKERS: PedestrianBehaviour = Object.freeze({
  id: 'walkers',
  anticipates: true,
  speedOf: (kind: PedestrianKind, random: () => number) => kind.speed[0] + random() * (kind.speed[1] - kind.speed[0]),
  goalOf: (agent: Pedestrian, street: StreetLayout, random: () => number): [number, number] => {
    const from = edgeOf(street, agent.x, agent.z)
    const choices = EDGES.filter((edge) => edge !== from)
    // the long edges are walked to more (their share by length)
    const weights = choices.map((edge) => (edge === 'west' || edge === 'east' ? street.width : street.length))
    let roll = random() * weights.reduce((a, b) => a + b, 0)
    let edge: Edge = choices[choices.length - 1]!
    for (let k = 0; k < choices.length; k++) {
      roll -= weights[k]!
      if (roll <= 0) {
        edge = choices[k]!
        break
      }
    }
    const inset = PEDESTRIAN_DEFAULTS.inset
    const hl = street.length / 2 - inset
    const hw = street.width / 2 - inset
    const along = random() * 2 - 1
    const [cx, cz] = street.centre
    if (edge === 'west') return [cx - hl, cz + along * hw]
    if (edge === 'east') return [cx + hl, cz + along * hw]
    if (edge === 'south') return [cx + along * hl, cz - hw]
    return [cx + along * hl, cz + hw]
  },
})

/**
 * A pressed crowd (a queue, a show, a stadium exit): `across` people side by side and as many rows as the count needs, in a hexagonal packing (rows `spacing * sqrt(3) / 2` apart), all standing, centred on the
 * street's centre with row 0 the nearest the player (the street's -z side), a few centimetres off the grid. At `spacing` 0.5 m that is 4.6 people/m2 (1 / (0.5 * 0.5 * 0.866)); a capsule of the
 * flow is 0.23 to 0.27 m of radius, so 0.5 m between axes is as close as the bodies go. The numbers go with it (`createPedestrianFlow({ behaviour, numbers })`): no steering apart (there is no
 * room to spread) and `crowdedGap` (a stumble with a body against it is a fall). The domino of the chain shows here and not in a loose crowd (`tests/pedestrian-chain.test.ts`).
 */
export const pressedCrowd = (options: { readonly across?: number; readonly spacing?: number; readonly seed?: number } = {}): { readonly behaviour: PedestrianBehaviour; readonly numbers: Partial<PedestrianNumbers> } => {
  const across = options.across ?? 6
  const spacing = options.spacing ?? 0.5
  const seed = options.seed ?? 1
  const jitter = (id: number): number => ((((id + 97 * seed) * 2654435761) >>> 0) % 1000) / 1000 * 0.12 - 0.06
  return {
    behaviour: {
      ...WALKERS,
      id: 'pressed-crowd',
      anticipates: false,
      startOf: (id, street) => {
        const row = Math.floor(id / across)
        return [street.centre[0] + ((id % across) - (across - 1) / 2) * spacing + (row % 2 === 1 ? spacing / 2 : 0) + jitter(id), street.centre[1] - 1 + row * spacing * (Math.sqrt(3) / 2)]
      },
      speedOf: () => 0,
      goalOf: (agent) => [agent.x, agent.z],
    },
    numbers: { separationPush: 0, crowdedGap: 0.15 },
  }
}

/** The engine the bodies walk in: the host's loop (its world steps them: the flow never steps it) and the height of the floor they are put on (metres, default 0). */
export type PedestrianPhysics = { readonly loop: PhysicsLoop; readonly floor?: number }

export type PedestrianFlowOptions = {
  readonly seed: number
  readonly physics: PedestrianPhysics
  readonly count: number
  readonly street?: Partial<StreetLayout>
  readonly kinds?: readonly PedestrianKind[]
  readonly behaviour?: PedestrianBehaviour
  readonly numbers?: Partial<PedestrianNumbers>
  readonly bump?: pure.BumpRules
  /** What a body that falls or stumbles does to the ones it reaches (`CHAIN_RULES` by default); null: a body thrown by a bump hits nobody (the flow before the chain). */
  readonly chain?: pure.ChainRules | null
  readonly aftermath?: AftermathRules
  /** What the blows of an outside body do (default `BLOW_RULES`). */
  readonly blows?: BlowRules
  /** Called when a body complains (stops and complains, or complains walking on). */
  readonly onComplaint?: (complaint: PedestrianComplaint) => void
  /**
   * The host draws the falls and says where each body lies (`PedestrianFlow.lieAt`): a body that falls stays on its feet in the engine until the host's first answer for that fall, as it is still drawn.
   * Without it the flow lays the body whole along its way at once, and with a slow frame the player stood in a box nobody saw, or went over a capsule already low (2026-12-22, a frame of 0.1 s).
   */
  readonly hostLays?: boolean
}

/** A blow landing on a body of the flow (`PedestrianFlow.strike`). */
export type PedestrianBlow = {
  /** Where the blow comes from (world x, z): the way it throws the body is from there to it, and whether the body saw it coming. Or `away` (the way it is thrown, world, unit). */
  readonly from?: readonly [number, number]
  readonly away?: readonly [number, number]
  /** The force: `impulse` (N s, read against the body's mass, by where it lands and with a spread) or a plain `energy` (0 to 1). */
  readonly impulse?: number
  readonly energy?: number
  readonly zone?: BlowZone
  /** Throws the body down whatever the force (a sweep). */
  readonly fell?: boolean
  readonly spin?: number
}

/** The counts of a flow: bumps (between walkers and with the player) and what they did to each body (one bump is two reactions),. */
export type PedestrianStats = { bumps: number; playerBumps: number; none: number; twists: number; staggers: number; falls: number; stops: number; glances: number; follows: number; apologies: number; chains: number; chainDepth: number; trips: number }

export type PedestrianFlow = {
  readonly agents: readonly Pedestrian[]
  readonly street: StreetLayout
  readonly behaviour: PedestrianBehaviour
  /** Seconds of flow time (the flow's steps taken x its step). */
  readonly time: number
  readonly stats: Readonly<PedestrianStats>
  /**
   * Drains the bumps the loop's fixed steps made since the last call (the player's reaction is in `bump.bump.b` of a bump whose `b` is `'player'`). It advances nothing: the flow moves inside the
   * host's loop and whoever owns the loop steps it (`loop.step(dt)`); `dt` is optional and not read (kept so a caller of the old fixed-step flow still compiles).
   */
  step(dt?: number): readonly PedestrianBump[]
  /** The bump rules this flow uses (`options.bump` or `BUMP_RULES`): the drawing reads the head's delay from them. */
  readonly bumpRules: pure.BumpRules
  /**
   * The bodies outside the flow it walks among (the player: `'player'` in the bumps), or null. Read by the flow's next decisions inside the loop: a host that sets it after its loop stepped
   * this frame is read one frame late (at 60 Hz, 1/60 s: the player moves 7.5 cm running).
   */
  setExternal(external: FlowExternal | null): void
  /**
   * A blow of the external body (the player: a punch, a kick, a shove) lands on body `id`: it reacts as a bump does (`BumpReaction`: shrugs, jolts, stumbles or falls by the energy, where it was hit
   * from and how it stood) and then does what the aftermath says (stops and complains, glances, follows), the one who hit being who it looks at. `away` is the way the blow throws it (world, unit);
   * `energy` (0 to 1, `pure.shoveEnergyOf`) or `impulse` (N s, read against the body's own mass) its force; `fell` throws it down whatever the force (a sweep). Answers what it did to the body (`'none'`
   * shrugged off), or null when the body was already stumbling or down (a second blow in the same breath is not played over it).
   */
  strike(id: number, blow: PedestrianBlow): pure.BumpKind | null
  /**
   * Holds body `id` in its state `seconds` more. For a body down it is how long its fall still lasts (the drawing knows its clips: the fall, the lie, the getting up; `downSeconds` when it says
   * nothing), 0 the moment it is on its feet: it takes the floor it lies on until then, and a body that will stop and complain does so after it, for as long as the stop lasts.
   */
  holdFor(id: number, seconds: number): void
  /** Moves body `id` by (dx, dz) world metres (where a getting up left it), inside the street: it walks there in the engine (`shiftSpeed`), stopped by what is in the way, never put inside it, turned `turn` radians (a body that turned over on the floor gets up facing another way). */
  moveBy(id: number, dx: number, dz: number, turn?: number): void
  /**
   * Where body `id` lies while it is down, as the drawing has it (its feet and its head on the floor: `lying.ts`), or null to let the flow lay it along the way it was thrown. Read while it is down
   * only, once a flow step (`layDown`), and kept on a grid of `LIE_GRID` metres: a drawing that poses its bodies at the frames of the screen hands a place that changes with the frame rate, and the
   * walkers' fixed steps read it on the grid so two runs whose frames differ by less than a grid cell take the same floor (the bodies are as deterministic as what the host hands in).
   * `'standing'`: the drawing keeps this fall on its feet (its clips are not there yet, it stumbles instead), so it takes no floor and the others step round it as round anyone standing.
   */
  lieAt(id: number, footprint: LyingFootprint | 'standing' | null): void
  /** The floor body `id` takes while it is down (the host's `lieAt` or the flow's own), or null on its feet. */
  footprintOf(id: number): LyingFootprint | null
  /** How high body `id` bars the way now (metres): its height on its feet, coming down with its fall and up with its getting up (the host's `LyingFootprint.height`, or by the time of its fall). */
  heightOf(id: number): number
  /** Whether body `id`, down, has the body from outside on top of it and waits for it to slide off (up to two seconds a fall): its time down stands still, and a host that draws the fall holds the getting up there. */
  pinned(id: number): boolean
  /** The flow's numbers (`PEDESTRIAN_DEFAULTS` with the options' over them): a host draws and lays its bodies by them (`lyingRadius`). */
  readonly numbers: PedestrianNumbers
  /** Milliseconds the flow spent inside the loop's last frame: its decisions and the engine moving its bodies (`moveCharacter`, the sweeps of each capsule). A measure, never an input. */
  readonly frameMs: number
  /** Takes the bodies out of the engine and the flow out of the loop. */
  dispose(): void
}

/** A flow of `count` bodies on a street, seeded (`seed`): `kinds` and `behaviour` say who they are and what they want (`STREET_KINDS` and `WALKERS` by default). */
export const createPedestrianFlow = (options: PedestrianFlowOptions): PedestrianFlow => {
  const N: PedestrianNumbers = { ...PEDESTRIAN_DEFAULTS, ...options.numbers }
  const street: StreetLayout = { centre: options.street?.centre ?? [0, 0], length: options.street?.length ?? 20, width: options.street?.width ?? 7 }
  const kinds = options.kinds ?? STREET_KINDS
  const behaviour = options.behaviour ?? WALKERS
  const rules = options.bump ?? pure.BUMP_RULES
  const chain = options.chain === undefined ? pure.CHAIN_RULES : options.chain
  const aftermath = options.aftermath ?? AFTERMATH_RULES
  const blows = options.blows ?? BLOW_RULES
  // its own stream: the choice of what a body does after a bump does not move the walks
  const afterRandom = createRng((Math.imul(options.seed, 0x9e3779b1) + 77) >>> 0)
  // and its own for how loose each body is at a contact (`BumpBody.give`): who turns of two that meet does not move the walks either
  // and its own for the spread of a blow and the roll of a knockout: the blows of the player do not move the walks either
  const blowRandom = createRng((Math.imul(options.seed, 0xc2b2ae35) + 211) >>> 0)
  const giveRandom = createRng((Math.imul(options.seed, 0x85ebca6b) + 131) >>> 0)
  // and its own for who trips over a body down: a body on the floor does not move the walks either
  const tripRandom = createRng((Math.imul(options.seed, 0x27d4eb2f) + 59) >>> 0)
  const giveOf = (): number => N.give[0] + giveRandom() * (N.give[1] - N.give[0])
  const random = createRng(options.seed)
  const loop = options.physics.loop
  const world = loop.world
  const floor = options.physics.floor ?? 0
  // the flow decides every `every` steps of the engine (its own step, a whole number of the world's), the engine moves the bodies every step
  const every = Math.max(1, Math.round(N.step / world.fixedStep))
  const flowStep = every * world.fixedStep
  const between = (range: readonly [number, number]): number => range[0] + random() * (range[1] - range[0])
  const kindOf = (): PedestrianKind => {
    let roll = random() * kinds.reduce((sum, kind) => sum + kind.share, 0)
    for (const kind of kinds) if ((roll -= kind.share) <= 0) return kind
    return kinds[kinds.length - 1]!
  }
  const hl = street.length / 2 - 0.3
  const hw = street.width / 2 - 0.3
  const agents: Pedestrian[] = []
  for (let id = 0; id < options.count; id++) {
    const kind = kindOf()
    // a place on the street not on top of another body (a few draws, then wherever the last one fell)
    const start = behaviour.startOf?.(id, street)
    let x = start?.[0] ?? 0
    let z = start?.[1] ?? 0
    for (let tries = 0; !start && tries < 24; tries++) {
      x = street.centre[0] + (random() * 2 - 1) * hl
      z = street.centre[1] + (random() * 2 - 1) * hw
      if (agents.every((other) => Math.hypot(other.x - x, other.z - z) > 0.9)) break
    }
    const agent: Pedestrian = { id, kind, x, z, vx: 0, vz: 0, yaw: 0, cruise: behaviour.speedOf(kind, random), goal: [x, z], state: 'walking', hold: 0, held: 0, reaction: null, look: 0, lookAt: null, distracted: 0, nextRoll: between(N.attentionEvery), shift: [0, 0], temper: temperOf(options.seed, id), pending: null, after: null }
    agent.goal = behaviour.goalOf(agent, street, random)
    agent.yaw = Math.atan2(agent.goal[0] - x, agent.goal[1] - z)
    agent.vx = Math.sin(agent.yaw) * agent.cruise
    agent.vz = Math.cos(agent.yaw) * agent.cruise
    agents.push(agent)
  }
  // each body a walking capsule of the engine, its feet on the floor
  const bodies: CharacterId[] = agents.map((agent) =>
    world.createCharacter({ position: [agent.x, floor, agent.z], radius: agent.kind.radius, halfHeight: Math.max(0, N.height / 2 - agent.kind.radius), mass: agent.kind.mass, strength: N.strength, ...(N.lyingFloor ? { stepHeight: N.stepHeight } : {}), shadow: 'character' }),
  )
  const shadows = bodies.map((body) => world.characterBody(body)!)
  const feet = new Float64Array(3)
  // a body down is a capsule as low as its shoulders are wide (a ball of its radius): no standing column where it lies, its box (`corpses`) is what bars the way, as high as the body still is; it stands again once it fits
  const standing = agents.map((agent) => ({ radius: agent.kind.radius, halfHeight: Math.max(0, N.height / 2 - agent.kind.radius) }))
  const lying = agents.map((agent) => ({ radius: agent.kind.radius, halfHeight: 0 }))
  const isLow = new Uint8Array(agents.length)
  // where a body moved by the flow is walking to (NaN: nowhere) and the seconds it has left
  const target = new Float64Array(agents.length * 2).fill(Number.NaN)
  const targetFor = new Float64Array(agents.length)
  /** The walkers (the first `raisedCount`) whose feet are higher than a step (`ABOVE_STEP`): on a body down. */
  const raised = new Int32Array(agents.length)
  let raisedCount = 0
  /** Where the engine has each body now. */
  const readBodies = (): void => {
    raisedCount = 0
    for (let i = 0; i < agents.length; i++) {
      world.readCharacter(bodies[i]!, feet, 0)
      if (feet[1]! > floor + N.stepHeight + ABOVE_STEP) raised[raisedCount++] = i
      agents[i]!.x = feet[0]!
      agents[i]!.z = feet[2]!
    }
  }
  /** Sends body `i` to (x, z) inside the street (the end of a stumble's steps, where a getting up left it): it walks there in the engine's next steps, swept, never put inside anything. */
  const placeAt = (i: number, x: number, z: number): void => {
    target[i * 2] = Math.max(street.centre[0] - hl, Math.min(street.centre[0] + hl, x))
    target[i * 2 + 1] = Math.max(street.centre[1] - hw, Math.min(street.centre[1] + hw, z))
    targetFor[i] = N.shiftSeconds
  }
  /** The velocity that brings body `i` to where it was sent, this step of `h` (null when it was sent nowhere, is there, or ran out of time: stopped by what is in the way). */
  const towardTarget = (i: number, h: number): readonly [number, number] | null => {
    const tx = target[i * 2]!
    if (Number.isNaN(tx)) return null
    const agent = agents[i]!
    const dx = tx - agent.x
    const dz = target[i * 2 + 1]! - agent.z
    const d = Math.hypot(dx, dz)
    targetFor[i] = targetFor[i]! - h
    if (d < 0.01 || targetFor[i]! < 0) {
      target[i * 2] = Number.NaN
      return null
    }
    const speed = Math.min(N.shiftSpeed, d / h)
    return [(dx / d) * speed, (dz / d) * speed]
  }
  let external: FlowExternal | null = null
  let time = 0
  let steps = 0
  const stats: PedestrianStats = { bumps: 0, playerBumps: 0, none: 0, twists: 0, staggers: 0, falls: 0, stops: 0, glances: 0, follows: 0, apologies: 0, chains: 0, chainDepth: 0, trips: 0 }
  /** The pairs in contact (key `a:b`, `a:player`) and when each last touched: a pair still touching does not bump again (`contact.ts`). */
  const contacts = createContactLatch(N)
  const viewAngle = (N.fieldOfView * Math.PI) / 180
  /** How far (m) from (x, z) the street's edge is along the unit way (dx, dz): the room a body has to step that way before the kerb holds it. */
  const roomAlong = (x: number, z: number, dx: number, dz: number): number => {
    const tx = dx > 1e-6 ? (street.centre[0] + hl - x) / dx : dx < -1e-6 ? (street.centre[0] - hl - x) / dx : Infinity
    const tz = dz > 1e-6 ? (street.centre[1] + hw - z) / dz : dz < -1e-6 ? (street.centre[1] - hw - z) / dz : Infinity
    return Math.max(0, Math.min(tx, tz))
  }
  /** Seconds each body has gone slower than `stuckSpeed` while it wants to walk, and where each was at the last decision. */
  const stalled = new Float64Array(agents.length)
  /** A body turned by its getting up stands and turns to its way before it walks (`WALK_AFTER_TURN`): walked at once, it slid backwards or sideways while it turned. */
  // 1 while it turns, 2 while it has no way to turn to (held by the others: that counts for asking passage)
  const turning = new Uint8Array(agents.length)
  /** Seconds left of each body's passage and of the wait before it may ask for another. */
  const passing = new Float64Array(agents.length)
  const passWait = new Float64Array(agents.length)
  /** How fast each body wanted to go at the last decision (m/s): a body that wanted to stand is not held. */
  const wantedSpeed = new Float64Array(agents.length)
  const lastAt = new Float64Array(agents.length * 2).fill(Number.NaN)
  /** The body each one was thrown as by its last bump (a fall or a stumble), seconds into it, and how many bodies the push went through to reach it (0: a walker or the player hit it). */
  const toppling: (pure.Toppling | null)[] = agents.map(() => null)
  const toppleAt = new Float64Array(agents.length)
  /** The flow step each toppling takes space from: the one after the bump that threw it, so a body hit in this step is not thrown on in the same step (whatever its place in the loop). */
  const toppleFrom = new Int32Array(agents.length)
  const generation = new Int32Array(agents.length)
  /** The flow time each body last took a chain bump, and the bodies each toppling already hit (one body is hit once by one fall). */
  const lastChain = new Float64Array(agents.length).fill(-Infinity)
  const hitBy = new WeakMap<pure.Toppling, Set<number | 'player'>>()
  /** The way each body was thrown by its last fall (world, unit), the host's footprint of it lying, how many times it fell, and the walkers that already met it down this time (`walker:lying:fall`). */
  const fallWay = new Float64Array(agents.length * 2)
  const lieGiven: (LyingFootprint | null)[] = agents.map(() => null)
  const fallCount = new Int32Array(agents.length)
  /** The fall (`fallCount`) of each body down each walker last met (`walker * count + down`, 0 none): one meeting of a fall rolls one trip; it does not grow (a fall is counted from 1). */
  const metDown = new Int32Array(agents.length * agents.length)
  /** Bodies that will stare once their reaction is over. */
  const staring = new Set<number>()
  /** Seconds a body holds its state after its reaction is over: the stop of one that will stop and stare (its `hold` counts both). */
  const stopAfter = (agent: Pedestrian): number => (staring.has(agent.id) ? (agent.pending?.seconds ?? 0) : 0)
  /** On its feet in its fall (the host moves it where the getting up left it, or never laid it down: `lieAt`): it takes no floor. */
  const risen = new Uint8Array(agents.length)
  const footprintOf = (i: number): LyingFootprint | null => {
    const agent = agents[i]!
    if (!N.lyingFloor || agent.state !== 'fall' || risen[i]) return null
    return lieGiven[i] ?? lyingAlong(agent.x, agent.z, [fallWay[i * 2]!, fallWay[i * 2 + 1]!], N.lyingBack, N.lyingAhead, N.lyingRadius)
  }
  /**
   * The bodies down this step (`lyingIds`, the first `lyingCount`), where each lies (`downAt`, by id, null on its feet) and the points of it a walker looks ahead at (`lookAt_`, x z pairs, by id):
   * made once a flow step in `layDown`, read by every walker without making anything.
   */
  const lyingIds = new Int32Array(agents.length)
  let lyingCount = 0
  const downAt: (LyingFootprint | null)[] = agents.map(() => null)
  const lookPoints: number[][] = agents.map(() => [])
  const near = { x: 0, z: 0, d: 0 }
  const against: number[] = []
  /**
   * Each body down as the engine has it: a box along its footprint as high as the body still is (`heightOf`: standing height as its fall begins, its thickness lying; `character` layer, as the capsule it stands for: the player's `agent` meets a character and not a corpse; kinematic: it follows the footprint as the host changes it), null on its feet or
   * getting up. A box and not a capsule: a capsule's round flank is a slope a walker's capsule walks up (8 cm into the body, measured); the box's sides are walls over its step height.
   */
  const corpses: (BodyId | null)[] = agents.map(() => null)
  /** The half length and the height each body down's box was made with (`CORPSE_TOLERANCE`). */
  const corpseHalf = new Float64Array(agents.length)
  const corpseHeight = new Float64Array(agents.length)
  /** Where each body down's box has its ends now (x z of the feet, x z of the head: `CORPSE_SPEED`). */
  const corpseEnds = new Float64Array(agents.length * 4)
  /** Moves the ends of body `i`'s box toward `footprint`; a box not made yet begins there. */
  const followEnds = (i: number, footprint: LyingFootprint): void => {
    const most = corpses[i] === null ? Infinity : CORPSE_SPEED * flowStep
    for (let k = i * 4; k < i * 4 + 4; k += 2) {
      const end = k === i * 4 ? footprint.from : footprint.to
      const dx = end[0] - corpseEnds[k]!
      const dz = end[1] - corpseEnds[k + 1]!
      const d = Math.hypot(dx, dz)
      const share = d > most ? most / d : 1
      corpseEnds[k] = corpseEnds[k]! + dx * share
      corpseEnds[k + 1] = corpseEnds[k + 1]! + dz * share
    }
  }
  const heightOf = (i: number): number => {
    const agent = agents[i]!
    if (agent.state !== 'fall' || risen[i]) return N.height
    const lying = 2 * (lieGiven[i]?.radius ?? N.lyingRadius)
    return Math.max(lying, lieGiven[i]?.height ?? downHeightAt(agent.held, agent.held + agent.hold - stopAfter(agent), N.height, lying))
  }
  /** Body `i`'s capsule made low (`true`) or standing; false when it does not fit yet. */
  const setLow = (i: number, low: boolean): boolean => {
    if (low !== (isLow[i] === 1) && world.setCharacterShape(bodies[i]!, low ? lying[i]! : standing[i]!)) isLow[i] = low ? 1 : 0
    return low === (isLow[i] === 1)
  }
  /** Where a body down's box is (made once, written each flow step: the engine copies it). */
  const place = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number], half: 0, height: 0 }
  const corpsePlace = (i: number): typeof place => {
    const height = heightOf(i)
    const feetX = corpseEnds[i * 4]!
    const feetZ = corpseEnds[i * 4 + 1]!
    const headX = corpseEnds[i * 4 + 2]!
    const headZ = corpseEnds[i * 4 + 3]!
    const dx = headX - feetX
    const dz = headZ - feetZ
    const length = Math.hypot(dx, dz)
    const ux = length > 1e-6 ? dx / length : 1
    const uz = length > 1e-6 ? dz / length : 0
    // the box's z along the footprint: a turn about the vertical
    const yaw = Math.atan2(ux, uz)
    place.position[0] = (feetX + headX) / 2
    place.position[1] = floor + height / 2
    place.position[2] = (feetZ + headZ) / 2
    place.rotation[1] = Math.sin(yaw / 2)
    place.rotation[3] = Math.cos(yaw / 2)
    place.half = length / 2
    place.height = height
    return place
  }

  const dropCorpse = (i: number): void => {
    const body = corpses[i]
    if (body === null || body === undefined) return
    if (world.has(body)) world.removeBody(body)
    corpses[i] = null
    setTipping(i, null)
  }
  /** The body from outside on each body down it is sliding off (null: none), where their boxes stay meanwhile (`readPose`), the way it slides (world, unit; 0 0 no floor is free) and the flow time it looks for it again. */
  const tipping: (BodyId | null)[] = agents.map(() => null)
  const tipAt = new Float64Array(agents.length * 7)
  const tipWay: [number, number, number] = [0, 0, 0]
  let tipLook = 0
  /** Seconds each body has had someone sliding off it in this fall. */
  const tipFor = new Float64Array(agents.length)
  const pinned = (i: number): boolean => (tipping[i] ?? null) !== null && tipFor[i]! < TIP_WAIT
  const found: BodyId[] = []
  /** The way to the nearest free floor from (x, z), over what is `top` high, into `tipWay`. */
  const wayOff = (x: number, z: number, top: number): void => {
    tipWay[0] = tipWay[2] = 0
    let nearest = Infinity
    for (let k = 0; k < TIP_WAYS; k++) {
      const angle = (k / TIP_WAYS) * 2 * Math.PI
      const dx = Math.sin(angle)
      const dz = Math.cos(angle)
      for (let d = TIP_STRIDE; d <= TIP_FAR && d < nearest; d += TIP_STRIDE) {
        const px = x + dx * d
        const pz = z + dz * d
        if (world.overlapSphere([px, top + TIP_REACH + TIP_FIT, pz], TIP_PASS, found, { layers: TIP_SOLID }) > 0) break
        if (world.overlapSphere([px, floor + TIP_REACH + TIP_FIT, pz], TIP_FIT, found, { layers: TIP_SOLID }) > 0) continue
        nearest = d
        tipWay[0] = dx
        tipWay[2] = dz
      }
    }
  }
  /** The body from outside when it is on body `i`'s box and slides off it (lying on it, or on it in any way as it grows), else null. */
  const tips = (i: number, footprint: LyingFootprint): BodyId | null => {
    const body = corpses[i]
    if (!external || body === null || body === undefined) return null
    nearestOnFootprintInto(footprint, external.x, external.z, near)
    if (near.d > external.radius + footprint.radius + 0.5) return null
    const height = heightOf(i)
    const grows = height > corpseHeight[i]! + TIP_RISE
    // (still going down: what is on it goes down with it)
    if (!grows && height > 2 * footprint.radius + TIP_RISE) return null
    const at = i * 7
    if (tipping[i] === null) world.readPose(body, tipAt, at)
    const top = floor + corpseHeight[i]!
    // (its own ball may stand out of the top of the box, with who is on it on the ball)
    const reach = Math.max(TIP_REACH, (floor + 2 * agents[i]!.kind.radius - top) / 2 + TIP_REACH)
    const over = (y: number): boolean => world.overlapShape({ kind: 'box', half: [footprint.radius, reach, corpseHalf[i]! + footprint.radius] }, [tipAt[at]!, y, tipAt[at + 2]!], [0, tipAt[at + 4]!, 0, tipAt[at + 6]!], found, { layers: ['agent'] }) > 0
    if (!grows && over(top + TIP_STANDING)) return null
    if (!over(top + reach)) return null
    const rider = found[0]!
    if (time >= tipLook) {
      wayOff(external.x, external.z, top)
      tipLook = time + TIP_LOOK
    }
    return rider
  }
  /** Body `i` is slid off by `rider` from now on (null: by none). Its own ball stands out of the top of its box: the rider lies on the box, not on it. */
  const setTipping = (i: number, rider: BodyId | null): void => {
    const last = tipping[i]!
    if (last === rider) return
    if (last !== null && world.has(last)) world.ignorePair(shadows[i]!, last, false)
    if (rider !== null) world.ignorePair(shadows[i]!, rider, true)
    tipping[i] = rider
  }
  /**
   * The walkers the engine put on top of each body down (it was made or grew under them): they come down through it to the floor and do not meet it, neither its box nor its ball, until they are off
   * it (the flow walks them out along the floor, `keepOff`). Left there they went up with it to 1.7 m as it got up, while they were drawn on the floor.
   */
  const crossed: number[][] = agents.map(() => [])
  /** (two bodies are each in the other's list when both are down: they meet again when both let go) */
  const meetAgain = (i: number, id: number): void => {
    if (!crossed[id]!.includes(i)) world.ignorePair(shadows[i]!, shadows[id]!, false)
  }
  const comeDown = (i: number, box: BodyId, footprint: LyingFootprint): void => {
    const over = crossed[i]!
    for (let k = over.length - 1; k >= 0; k--) {
      const agent = agents[over[k]!]!
      nearestOnFootprintInto(footprint, agent.x, agent.z, near)
      if (near.d < footprint.radius + agent.kind.radius + ON_CORNER) world.ignorePair(box, shadows[agent.id]!, true)
      else {
        world.ignorePair(box, shadows[agent.id]!, false)
        over.splice(k, 1)
        meetAgain(i, agent.id)
      }
    }
    for (let k = 0; k < raisedCount; k++) {
      const agent = agents[raised[k]!]!
      if (agent.id === i || over.includes(agent.id)) continue
      nearestOnFootprintInto(footprint, agent.x, agent.z, near)
      if (near.d >= footprint.radius + agent.kind.radius + ON_CORNER) continue
      world.ignorePair(box, shadows[agent.id]!, true)
      world.ignorePair(shadows[i]!, shadows[agent.id]!, true)
      over.push(agent.id)
    }
  }
  const layDown = (): void => {
    lyingCount = 0
    for (let i = 0; i < agents.length; i++) {
      const footprint = risen[i] ? null : footprintOf(i)
      downAt[i] = footprint
      if (!footprint) {
        dropCorpse(i)
        tipFor[i] = 0
        for (const id of crossed[i]!.splice(0)) meetAgain(i, id)
        if (agents[i]!.state !== 'fall') risen[i] = 0
        continue
      }
      lyingIds[lyingCount++] = i
      footprintPointsInto(footprint, N.lyingLook, lookPoints[i]!)
      // its capsule goes low as the box takes its place (after it, the box would be in the capsule's way)
      if (!setLow(i, true)) continue
      setTipping(i, tips(i, footprint))
      if (tipping[i] !== null) {
        tipFor[i] = tipFor[i]! + flowStep
        continue
      }
      followEnds(i, footprint)
      corpsePlace(i)
      if (Math.abs(place.half - corpseHalf[i]!) * 2 > CORPSE_TOLERANCE || Math.abs(place.height - corpseHeight[i]!) > CORPSE_TOLERANCE) dropCorpse(i)
      const body = corpses[i]
      if (body === null || body === undefined) {
        corpseHalf[i] = place.half
        corpseHeight[i] = place.height
        corpses[i] = world.createBody({ shape: { kind: 'box', half: [footprint.radius, place.height / 2, place.half + footprint.radius] }, motion: 'kinematic', position: [...place.position], rotation: [...place.rotation], layer: 'character', user: -1 })
      } else world.moveKinematic(body, place.position, place.rotation, flowStep)
      comeDown(i, corpses[i]!, footprint)
    }
  }
  /** Body `i`'s velocity kept off every body down but its own (`keepOff`); answers the bodies down it is against (the same array each call: read it before the next). */
  const offTheDown = (i: number, velocity: [number, number], dt: number): readonly number[] => {
    const agent = agents[i]!
    against.length = 0
    for (let k = 0; k < lyingCount; k++) {
      const id = lyingIds[k]!
      if (id === i) continue
      const footprint = downAt[id]!
      nearestOnFootprintInto(footprint, agent.x, agent.z, near)
      if (near.d > agent.kind.radius + footprint.radius + 3) continue
      if (keepOff(footprint, agent.x, agent.z, agent.kind.radius, velocity, dt, N.touch)) against.push(id)
    }
    return against
  }

  const sees = (agent: Pedestrian, x: number, z: number): boolean => {
    return facesWithin(agent.yaw, [agent.x, agent.z], [x, z], viewAngle)
  }

  /** Whether a walker saw the contact coming: not distracted, walking and the other within its view. */
  const prepared = (agent: Pedestrian, ox: number, oz: number): boolean => agent.distracted === 0 && agent.state === 'walking' && sees(agent, ox, oz)

  /**
   * Whether the body from outside saw a contact at (ox, oz) coming, by the walkers' rule (`prepared`): on its feet (not going down or stumbling, `toppling`, as a walker's state is `walking`) and
   * within `PLAYER_SEES` of its front (read narrower than a walker's field on purpose: it is the host's body, whose view the flow does not know; owner, 2026-12-21: "cai se pego de surpresa": into
   * its back or its side it does not brace, and falls as a walker surprised does).
   */
  const playerPrepared = (ox: number, oz: number): boolean => external !== null && !external.toppling && facesWithin(external.yaw, [external.x, external.z], [ox, oz], PLAYER_SEES)

  /** What one bump does to a body of the flow: its state and hold, the look at the other, the stumble's shift, and the counts. */
  /** The complaints of this step: delivered to the host from `step()`, outside the engine's phase. */
  const complaints: PedestrianComplaint[] = []
  /**
   * A stumble is steps, and steps need room: with a body (or the body from outside) against it in their way there is none, and the one who would have stumbled goes down (a pressed crowd falls
   * where a free one stumbles: the push has nowhere to go). The way is where it was thrown (`kick`); the body must be against it (`crowdedGap`): a free crowd stumbles as before.
   */
  const packed = (agent: Pedestrian | 'player', reaction: pure.BumpReaction): pure.BumpReaction => {
    if (reaction.outcome.kind !== 'stagger' || N.crowdedGap <= 0) return reaction
    const length = Math.hypot(reaction.kick[0], reaction.kick[1])
    if (length < 1e-6) return reaction
    // the body from outside is read by the same rule as a walker (owner, 2026-12-21: "meu personagem correndo e trombando não está caindo, mas os outros sim")
    const self = agent === 'player' ? external : { x: agent.x, z: agent.z, radius: agent.kind.radius }
    if (!self) return reaction
    const wx = reaction.kick[0] / length
    const wz = reaction.kick[1] / length
    const blocks = (ox: number, oz: number, radius: number): boolean => {
      const dx = ox - self.x
      const dz = oz - self.z
      const along = dx * wx + dz * wz
      const side = Math.abs(dx * wz - dz * wx)
      return along > 0 && along < self.radius + radius + N.crowdedGap && side < self.radius + radius
    }
    if (agents.some((o) => o !== agent && blocks(o.x, o.z, o.kind.radius)) || (agent !== 'player' && external && blocks(external.x, external.z, external.radius))) return { ...reaction, outcome: { ...reaction.outcome, kind: 'fall', steps: 0, hard: false } }
    return reaction
  }
  const react = (agent: Pedestrian, other: number | 'player', given: pure.BumpReaction, bumper: boolean, blow = false, through = 0, trip = false): void => {
    const reaction = packed(agent, given)
    const outcome = reaction.outcome
    if (outcome.kind === 'none') {
      stats.none++
      // shrugged off (felt, not turned): it still looks at the other, the drawing turning the head late; one already reacting keeps its own look
      if (reaction.request.energy >= rules.feltFrom && agent.reaction === null && agent.lookAt === null) {
        agent.lookAt = other
        agent.look = rules.look
      }
      return
    }
    // a body already down or stumbling keeps what it is doing (a second bump in the same breath is not played over it); a blow on one stumbling can still throw it down (it is off balance)
    if (agent.state === 'fall' || (agent.state === 'stagger' && !(blow && outcome.kind === 'fall'))) return
    if (agent.state === 'stagger') endSteps(agent)
    // a bump during a stop or a gesture: what it was about to do is dropped, the new bump decides again
    staring.delete(agent.id)
    agent.after = null
    agent.pending = null
    const stagger = outcome.kind === 'fall' ? null : pure.staggerOf(reaction.request)
    agent.reaction = { with: other, outcome, request: reaction.request, stagger, ...(blow ? { limp: true } : {}) }
    agent.held = 0
    generation[agent.id] = through
    stats.chainDepth = Math.max(stats.chainDepth, through)
    if (outcome.kind === 'twist') {
      stats.twists++
      agent.state = 'twist'
      agent.hold = stagger?.seconds ?? rules.twistSeconds
    } else if (outcome.kind === 'stagger') {
      stats.staggers++
      agent.state = 'stagger'
      agent.hold = stagger?.seconds ?? 1
      // the steps carry the body: the shift (its frame) of the steps of its push's sector and count (`shoveSectorPlanOf`: the clip the drawing plays), turned to the world and added when they end
      const count = stagger?.recovery?.count ?? 0
      const shift = count > 0 ? pure.shoveSectorPlanOf(pure.shoveSectorOf(reaction.request.direction), count).pelvis.shift : ([0, 0] as const)
      const c = Math.cos(agent.yaw)
      const s = Math.sin(agent.yaw)
      agent.shift = [shift[0] * c + shift[1] * s, -shift[0] * s + shift[1] * c]
      agent.vx = 0
      agent.vz = 0
    } else {
      stats.falls++
      agent.state = 'fall'
      agent.hold = N.downSeconds
      const kick = Math.hypot(reaction.kick[0], reaction.kick[1])
      fallWay[agent.id * 2] = kick > 1e-9 ? reaction.kick[0] / kick : Math.sin(agent.yaw)
      fallWay[agent.id * 2 + 1] = kick > 1e-9 ? reaction.kick[1] / kick : Math.cos(agent.yaw)
      lieGiven[agent.id] = null
      risen[agent.id] = options.hostLays === true ? 1 : 0
      fallCount[agent.id] = fallCount[agent.id]! + 1
      agent.vx = 0
      agent.vz = 0
    }
    // a body thrown goes on as a moving mass for the ones in its way (`bump-chain.ts`)
    toppleAt[agent.id] = 0
    toppleFrom[agent.id] = steps + 1
    const thrown = chain && outcome.kind !== 'twist' ? pure.topplingOf(reaction, agent.hold, chain, through) : null
    toppling[agent.id] = thrown
    // it goes away from the one that threw it: it does not hit it back
    if (thrown) hitBy.set(thrown, new Set([other]))
    // what it does after (`aftermath.ts`): the bumper may apologise; the one bumped stops and complains, complains walking on, or follows. A trip over a body down, or a bump with one lying on the
    // floor, is no one's doing: no complaint at someone on the ground
    if (trip || (typeof other === 'number' && downAt[other] !== null)) return
    const plan = bumper ? apologyOf(afterRandom, aftermath) : aftermathOf(Math.min(1, outcome.ratio), agent.temper, afterRandom, aftermath)
    if (!plan) return
    if (plan.kind === 'follow') stats.follows++
    if (plan.kind === 'follow' || plan.kind === 'apologise') {
      if (plan.kind === 'apologise') stats.apologies++
      agent.pending = plan.kind === 'follow' ? null : plan
      if (plan.kind === 'apologise') {
        agent.look = rules.look + agent.hold
        agent.lookAt = other
      }
      return
    }
    agent.look = rules.look + agent.hold + (plan.kind === 'stop' ? plan.seconds : 0)
    agent.lookAt = other
    agent.pending = plan
    complaints.push({ time, id: agent.id, with: other, kind: plan.kind, energy: reaction.request.energy })
    if (plan.kind === 'stop') {
      stats.stops++
      agent.hold += plan.seconds
      staring.add(agent.id)
    } else stats.glances++
  }

  /** Who bumped: the body that advanced against the other (its own speed toward it is the bigger one); a tie goes to the distracted one, then to `a`. */
  const bumperOf = (a: Pedestrian, other: { x: number; z: number; vx: number; vz: number; distracted: number }, who: 'a' | 'b'): boolean => {
    const dx = other.x - a.x
    const dz = other.z - a.z
    const d = Math.hypot(dx, dz) || 1
    const advanceA = (a.vx * dx + a.vz * dz) / d
    const advanceB = -(other.vx * dx + other.vz * dz) / d
    if (Math.abs(advanceA - advanceB) > 0.05) return who === 'a' ? advanceA > advanceB : advanceB > advanceA
    if (a.distracted !== other.distracted) return who === 'a' ? a.distracted > other.distracted : other.distracted > a.distracted
    return who === 'a'
  }

  /** The side the other body of its reaction is on, in its frame: +1 its left, -1 its right (the push came from there). */
  const sideOf = (agent: Pedestrian): 1 | -1 => {
    const with_ = agent.reaction?.with ?? agent.lookAt
    const at = with_ === 'player' ? external : with_ !== null && with_ !== undefined ? agents[with_] : null
    if (!at) return 1
    return (at.x - agent.x) * Math.cos(agent.yaw) - (at.z - agent.z) * Math.sin(agent.yaw) >= 0 ? 1 : -1
  }

  const tick = (dt: number): PedestrianBump[] => {
    const bumps: PedestrianBump[] = []
    time = (steps + 1) * flowStep
    layDown()
    // ---- the wanted velocity of each walker ------------------------------------------------------------------------------------------------------------------------------
    const wanted: [number, number][] = []
    for (const [i, agent] of agents.entries()) {
      // how long it has made no way (by where the engine has it, not by what it wanted)
      const moved = Number.isNaN(lastAt[i * 2]!) ? Infinity : Math.hypot(agent.x - lastAt[i * 2]!, agent.z - lastAt[i * 2 + 1]!) / dt
      lastAt[i * 2] = agent.x
      lastAt[i * 2 + 1] = agent.z
      stalled[i] = agent.state === 'walking' && turning[i] !== 1 && Number.isNaN(target[i * 2]!) && wantedSpeed[i]! > 0.5 * agent.cruise && moved < N.stuckSpeed ? stalled[i]! + dt : 0
      if (passing[i]! > 0) {
        if ((passing[i] = passing[i]! - dt) <= 0) passWait[i] = N.passageCooldown
      } else {
        passWait[i] = Math.max(0, passWait[i]! - dt)
        if (stalled[i]! > N.stuckAfter && passWait[i] === 0) {
          passing[i] = N.passageFor
          stalled[i] = 0
        }
      }
      agent.look = Math.max(0, agent.look - dt)
      if (agent.look === 0) agent.lookAt = null
      // the lapses of attention
      if ((agent.nextRoll -= dt) <= 0) {
        agent.nextRoll = between(N.attentionEvery)
        if (random() < N.distractedChance) agent.distracted = between(N.distracted)
      }
      agent.distracted = Math.max(0, agent.distracted - dt)
      if (agent.after && (agent.after.t += dt) >= agent.after.seconds) agent.after = null
      if (agent.state !== 'walking' && !pinned(agent.id)) {
        agent.held += dt
        agent.hold -= dt
        const reactionEnd = agent.reaction?.stagger?.seconds ?? (agent.state === 'fall' ? agent.held + agent.hold - stopAfter(agent) : 0)
        if (staring.has(agent.id) && agent.state !== 'staring' && agent.held >= reactionEnd) {
          // its feet back under it: it stops and stares
          endSteps(agent)
          agent.state = 'staring'
          if (agent.pending) agent.after = { kind: agent.pending.kind, gesture: agent.pending.gesture, seconds: agent.pending.seconds, side: sideOf(agent), t: 0 }
          agent.pending = null
        }
        if (agent.hold <= 0) {
          endSteps(agent)
          staring.delete(agent.id)
          agent.state = 'walking'
          agent.reaction = null
          agent.held = 0
          agent.after = null
          // it walks on: a gesture while it does (look back and a short arm), the route back to its goal is the walking's own
          if (agent.pending) agent.after = { kind: agent.pending.kind, gesture: agent.pending.gesture, seconds: agent.pending.seconds, side: sideOf(agent), t: 0 }
          agent.pending = null
        }
      }
      if (agent.state === 'staring') {
        // standing: it turns to the one who bumped it
        const at = agent.lookAt === 'player' ? external : agent.lookAt !== null ? agents[agent.lookAt] : null
        if (at && agent.after?.kind === 'stop') {
          const delta = Math.atan2(Math.sin(Math.atan2(at.x - agent.x, at.z - agent.z) - agent.yaw), Math.cos(Math.atan2(at.x - agent.x, at.z - agent.z) - agent.yaw))
          const most = N.turnRate * dt
          agent.yaw += Math.max(-most, Math.min(most, delta))
        }
      }
      if (agent.state === 'stagger' || agent.state === 'fall' || agent.state === 'staring') {
        // standing still (or down): the velocity the others read (their look ahead, the contact's) is none, not what it walked at before
        agent.vx = 0
        agent.vz = 0
        wanted.push([0, 0])
        continue
      }
      let gx = agent.goal[0] - agent.x
      let gz = agent.goal[1] - agent.z
      let gl = Math.hypot(gx, gz)
      if (gl < N.arrive) {
        agent.goal = behaviour.goalOf(agent, street, random)
        gx = agent.goal[0] - agent.x
        gz = agent.goal[1] - agent.z
        gl = Math.hypot(gx, gz)
      }
      const speed = agent.cruise * (agent.state === 'twist' ? rules.twistSlow : 1)
      wantedSpeed[i] = speed
      let wx = (gx / (gl || 1)) * speed
      let wz = (gz / (gl || 1)) * speed
      // ---- looking ahead: the bodies it sees whose closest approach comes too near, soon
      if (behaviour.anticipates && agent.distracted === 0) {
        let ax = 0
        let az = 0
        const look = (ox: number, oz: number, ovx: number, ovz: number, radius: number): void => {
          const px = ox - agent.x
          const pz = oz - agent.z
          const d = Math.hypot(px, pz)
          if (d > N.sight || !sees(agent, ox, oz)) return
          const rvx = wx - ovx
          const rvz = wz - ovz
          const rv2 = rvx * rvx + rvz * rvz
          if (rv2 < 1e-6) return
          const tca = (px * rvx + pz * rvz) / rv2
          if (tca <= 0 || tca > N.horizon) return
          // where the other will be from it at the closest approach, and how near that is
          const mx = px - rvx * tca
          const mz = pz - rvz * tca
          const miss = Math.hypot(mx, mz)
          const room = agent.kind.radius + radius + N.clearance
          if (miss >= room) return
          // away from that point; dead ahead, to its right (the way people pass)
          let sx = -mx
          let sz = -mz
          if (miss < 0.05) {
            sx = -Math.cos(agent.yaw)
            sz = Math.sin(agent.yaw)
          }
          // dead ahead, the right is only a custom: the kerb does not hold the dodge in a dead end, it steps to the side that has the room
          if (miss < 0.05 && roomAlong(agent.x, agent.z, sx, sz) < room && roomAlong(agent.x, agent.z, -sx, -sz) > roomAlong(agent.x, agent.z, sx, sz)) {
            sx = -sx
            sz = -sz
          }
          const sl = Math.hypot(sx, sz) || 1
          const urgency = (1 - tca / N.horizon) * (1 - miss / room)
          ax += (sx / sl) * urgency
          az += (sz / sl) * urgency
        }
        for (const other of agents) if (other !== agent && (other.state !== 'fall' || risen[other.id])) look(other.x, other.z, other.vx, other.vz, other.kind.radius)
        // a body down is a still thing lying along the floor: it looks ahead at points of it
        for (let k = 0; k < lyingCount; k++) {
          const id = lyingIds[k]!
          if (id === agent.id) continue
          const points = lookPoints[id]!
          for (let p = 0; p < points.length; p += 2) look(points[p]!, points[p + 1]!, 0, 0, downAt[id]!.radius)
        }
        if (external) look(external.x, external.z, external.vx, external.vz, external.radius)
        wx += ax * speed * N.avoid
        wz += az * speed * N.avoid
        const wl = Math.hypot(wx, wz)
        if (wl > speed * 1.15) {
          wx *= (speed * 1.15) / wl
          wz *= (speed * 1.15) / wl
        }
      }
      // ---- the crowd's separation (crowd.update): neighbours within separation x (build_i + build_j) x sqrt(1.6) push it away
      let sx = 0
      let sz = 0
      const separate = (ox: number, oz: number, radius: number): void => {
        const ex = agent.x - ox
        const ez = agent.z - oz
        const e2 = ex * ex + ez * ez
        const rr = N.separation * ((agent.kind.radius + radius) / 0.22)
        if (e2 < rr * rr * 1.6 && e2 > 1e-6) {
          const e = Math.sqrt(e2)
          const w = (rr * 1.26 - e) / e
          sx += ex * w
          sz += ez * w
        }
      }
      for (const other of agents) {
        if (other === agent) continue
        const footprint = other.state === 'fall' ? downAt[other.id] : null
        // a body down pushes it off where it lies nearest, not off where it stood
        if (footprint) {
          nearestOnFootprintInto(footprint, agent.x, agent.z, near)
          separate(near.x, near.z, footprint.radius)
        } else separate(other.x, other.z, other.kind.radius)
      }
      if (passing[i]! > 0) {
        // held by the others' steering: it asks passage (see `stuckAfter`), to the side with the room, bodies there counted
        const rx = Math.cos(agent.yaw)
        const rz = -Math.sin(agent.yaw)
        const fx = Math.sin(agent.yaw)
        const fz = Math.cos(agent.yaw)
        const roomOf = (side: 1 | -1): number => {
          let room = Math.min(1.5, roomAlong(agent.x, agent.z, rx * side, rz * side))
          const count = (ox: number, oz: number): void => {
            const lateral = (ox - agent.x) * rx * side + (oz - agent.z) * rz * side
            const ahead = (ox - agent.x) * fx + (oz - agent.z) * fz
            if (lateral > 0 && lateral < 1.2 && ahead > -0.6 && ahead < 1.5) room -= 0.6
          }
          for (const other of agents) if (other !== agent) count(other.x, other.z)
          if (external) count(external.x, external.z)
          return room
        }
        const side = roomOf(1) >= roomOf(-1) ? 1 : -1
        wx = (rx * side * 0.7 + fx * 0.5) * agent.cruise
        wz = (rz * side * 0.7 + fz * 0.5) * agent.cruise
        wanted.push([wx, wz])
        continue
      }
      if (external) {
        // how fast the body from outside comes at this walker (m/s, relative); a runner's push is not answered by stepping out of its way
        const ex = agent.x - external.x
        const ez = agent.z - external.z
        const ed = Math.hypot(ex, ez) || 1
        const coming = ((external.vx - agent.vx) * ex + (external.vz - agent.vz) * ez) / ed
        const [from, to] = N.separationFades
        const fade = Math.max(0, Math.min(1, (to - coming) / (to - from)))
        const before = [sx, sz] as const
        sx = 0
        sz = 0
        separate(external.x, external.z, external.radius)
        sx = before[0] + sx * fade
        sz = before[1] + sz * fade
      }
      wanted.push([wx + sx * N.separationPush, wz + sz * N.separationPush])
    }
    // ---- the velocity it walks at (the engine moves it) and its turn ----------------------------------------------------------------------------------------------------
    const k = 1 - Math.exp(-dt * N.follow)
    /** The share of `v` that keeps a body at `p` inside [lo, hi] for the next step: at an edge it walks along it, never past it (and, pushed past it, back in at its own speed). */
    const inside = (v: number, p: number, lo: number, hi: number, most: number): number => {
      const ahead = p + v * dt
      if (ahead > hi) return Math.max(-most, (hi - p) / dt)
      if (ahead < lo) return Math.min(most, (lo - p) / dt)
      return v
    }
    for (const [i, agent] of agents.entries()) {
      const [wx, wz] = wanted[i]!
      if (agent.state === 'stagger' || agent.state === 'fall' || agent.state === 'staring') continue
      if (turning[i] !== 0) {
        // with no way to go (held by the others) it stands as it is and turns once it has one
        const wants = Math.hypot(wx, wz) > 0.2
        const off = wants ? Math.atan2(wx, wz) - agent.yaw : 0
        const delta = Math.atan2(Math.sin(off), Math.cos(off))
        if (!wants || Math.abs(delta) > WALK_AFTER_TURN) {
          turning[i] = wants ? 1 : 2
          const most = N.turnRate * dt
          agent.yaw += Math.max(-most, Math.min(most, delta))
          agent.vx = 0
          agent.vz = 0
          continue
        }
        turning[i] = 0
      }
      agent.vx += (wx - agent.vx) * k
      agent.vz += (wz - agent.vz) * k
      // the street's edges hold it in
      agent.vx = inside(agent.vx, agent.x, street.centre[0] - hl, street.centre[0] + hl, agent.cruise)
      agent.vz = inside(agent.vz, agent.z, street.centre[1] - hw, street.centre[1] + hw, agent.cruise)
      // never into a body down: it slides along it; one that comes up against it unaware may trip over it
      const velocity: [number, number] = [agent.vx, agent.vz]
      const against = offTheDown(i, velocity, dt)
      const speed0 = Math.hypot(agent.vx, agent.vz)
      agent.vx = velocity[0]
      agent.vz = velocity[1]
      for (const down of against) {
        const pair = i * agents.length + down
        if (metDown[pair] === fallCount[down]) continue
        metDown[pair] = fallCount[down]!
        if (tripRandom() >= tripChanceOf(speed0, N.tripChance)) continue
        stats.trips++
        // a misstep over it: thrown forward (its own frame) by a share of its speed, unbraced
        const energy = Math.min(1, (speed0 / pure.SHOVE_RULES.fullSpeed) * N.tripEnergy)
        const direction: readonly [number, number] = [0, 1]
        const balance: pure.ShoveBalance = { base: 'standing', tiredness: 0 }
        const outcome = pure.bumpOutcomeOf(energy, direction, balance, 0, rules)
        react(agent, down, { outcome, request: { direction, cause: 'bump', energy, balance, spin: 0, give: 1 }, kick: [Math.sin(agent.yaw) * energy, Math.cos(agent.yaw) * energy] }, false, false, 0, true)
        // it trips once a step, over the first one
        break
      }
      const speed = Math.hypot(agent.vx, agent.vz)
      if (speed > 0.2) {
        const want = Math.atan2(agent.vx, agent.vz)
        const delta = Math.atan2(Math.sin(want - agent.yaw), Math.cos(want - agent.yaw))
        const most = N.turnRate * dt
        agent.yaw += Math.max(-most, Math.min(most, delta))
      }
    }
    // ---- contacts: the bodies whose shoulders meet bump (once a touch); the engine keeps them apart -----------------------------------------------------------------
    const contact = (a: Pedestrian, bx: number, bz: number, bvx: number, bvz: number, byaw: number, bmass: number, bradius: number, key: string, b: number | 'player'): pure.Bump | null => {
      const d = Math.hypot(bx - a.x, bz - a.z)
      const reach = a.kind.radius + bradius + (b === 'player' && external?.skin !== undefined ? external.skin + 0.002 : N.touch)
      // a pair stays touching until it is a hand apart again (`releaseGap`): only a new touch bumps
      if (contacts.touch(key, d, reach, time) !== 'fresh') return null
      const giveA = giveOf()
      const giveB = giveOf()
      return pure.bumpOf(
        { place: [a.x, a.z], velocity: [a.vx, a.vz], yaw: a.yaw, mass: a.kind.mass, prepared: prepared(a, bx, bz), give: giveA },
        { place: [bx, bz], velocity: b === 'player' && external?.impact ? external.impact : [bvx, bvz], yaw: byaw, mass: bmass, give: giveB, prepared: b === 'player' ? playerPrepared(a.x, a.z) : prepared(agents[b]!, a.x, a.z) },
        rules,
      )
    }
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i]!
      for (let j = i + 1; j < agents.length; j++) {
        const b = agents[j]!
        if (Math.abs(b.x - a.x) > 1 || Math.abs(b.z - a.z) > 1) {
          contacts.release(`${i}:${j}`)
          continue
        }
        const bump = contact(a, b.x, b.z, b.vx, b.vz, b.yaw, b.kind.mass, b.kind.radius, `${i}:${j}`, j)
        if (!bump) continue
        stats.bumps++
        bumps.push({ time, a: i, b: j, at: [(a.x + b.x) / 2, (a.z + b.z) / 2], bump })
        react(a, j, bump.a, bumperOf(a, b, 'a'))
        react(b, i, bump.b, bumperOf(a, b, 'b'))
      }
      if (external) {
        const met = contact(a, external.x, external.z, external.vx, external.vz, external.yaw, external.mass, external.radius, `${i}:player`, 'player')
        if (!met) continue
        // the player's own reaction by the walkers' rule: a stumble with a body against it the way it is thrown is a fall (a pressed crowd)
        const bump: pure.Bump = { ...met, b: packed('player', met.b) }
        stats.bumps++
        stats.playerBumps++
        bumps.push({ time, a: i, b: 'player', at: [(a.x + external.x) / 2, (a.z + external.z) / 2], bump })
        react(a, 'player', bump.a, bumperOf(a, { ...external, distracted: 0 }, 'a'))
      }
    }
    if (chain) {
      // ---- the chain: a body thrown (a fall, a stumble) is a moving mass for the bodies its trunk reaches; `bumpOf` says what that does ---------------------------------
      /**
       * Whether a body hit from (px, pz) is pressed: another touching it on the far side, so the push has nowhere to give. Only in a pressed crowd (`crowdedGap` set, `pressedCrowd`): walkers
       * in single file on a street have room to give and step, and reading them as pressed turned a narrow lane's stumbles into falls that held the lane (seed 3 of the narrow-street test: 5.7 s and 10 held, against 2.1 s and 1 without it).
       */
      const isPressedAt = (x: number, z: number, radius: number, self: Pedestrian | null, px: number, pz: number): boolean => {
        if (N.crowdedGap <= 0) return false
        const dx = x - px
        const dz = z - pz
        const d = Math.hypot(dx, dz) || 1
        const wx = dx / d
        const wz = dz / d
        return agents.some((o) => {
          if (o === self) return false
          const ox = o.x - x
          const oz = o.z - z
          return ox * wx + oz * wz > 0 && Math.abs(ox * wz - oz * wx) < radius + o.kind.radius && Math.hypot(ox, oz) < radius + o.kind.radius + chain.pressedGap
        })
      }
      const isPressed = (target: Pedestrian, px: number, pz: number): boolean => isPressedAt(target.x, target.z, target.kind.radius, target, px, pz)
      /** One body thrown (feet at `x`, `z`, `at` s into it) against the others: each is hit once by it, and a body takes a chain bump once in `reactEvery` s. */
      const throwAgainst = (thrown: pure.Toppling, state: pure.TopplingState, x: number, z: number, yaw: number, mass: number, from: number | 'player', through: number): void => {
        const hit = hitBy.get(thrown) ?? new Set<number | 'player'>()
        hitBy.set(thrown, hit)
        const body = (point: pure.TopplingPoint, px: number, pz: number): pure.BumpBody => ({ place: [px, pz], velocity: point.velocity, yaw, mass: mass * state.mass, prepared: false, give: giveOf() })
        /** The first point of the trunk within reach of a body at (ox, oz): it and where it is. */
        const near = (ox: number, oz: number, radius: number): { readonly point: pure.TopplingPoint; readonly at: readonly [number, number] } | null => {
          for (const point of state.points) {
            const px = x + point.offset[0]
            const pz = z + point.offset[1]
            if (Math.hypot(ox - px, oz - pz) < chain.trunkRadius + radius) return { point, at: [px, pz] }
          }
          return null
        }
        for (const target of agents) {
          if (target.id === from || hit.has(target.id) || target.state === 'fall' || target.state === 'stagger' || time - lastChain[target.id]! < chain.reactEvery) continue
          const reached = near(target.x, target.z, target.kind.radius)
          if (!reached) continue
          const at_ = reached.at
          const pressed = isPressed(target, at_[0], at_[1])
          const bump = pure.bumpOf(body(reached.point, at_[0], at_[1]), { ...(pressed ? { base: chain.pressedBase } : {}), place: [target.x, target.z], velocity: [target.vx, target.vz], yaw: target.yaw, mass: target.kind.mass, give: giveOf(), prepared: prepared(target, at_[0], at_[1]) }, pressed ? { ...rules, absorb: Math.min(rules.absorb, chain.pressedAbsorb) } : rules)
          // a touch too light to be felt (the hips of a body falling against one standing against it) does not count as the hit: the chest and the head come after it, faster
          if (bump.closing <= 0 || bump.b.outcome.kind === 'none') continue
          hit.add(target.id)
          lastChain[target.id] = time
          stats.chains++
          bumps.push(from === 'player' ? { time, a: target.id, b: 'player', at: at_, bump: { ...bump, a: bump.b, b: bump.a }, chain: { from, generation: through } } : { time, a: from, b: target.id, at: at_, bump, chain: { from, generation: through } })
          react(target, from, bump.b, false, false, through)
        }
        if (from === 'player' || !external || hit.has('player')) return
        const reached = near(external.x, external.z, external.radius)
        if (!reached) return
        const onto = reached.at
        // pressed as a walker is (another body against it on the far side, in a pressed crowd): no slack, on one leg
        const pressedPlayer = isPressedAt(external.x, external.z, external.radius, null, onto[0], onto[1])
        const met = pure.bumpOf(body(reached.point, onto[0], onto[1]), { ...(pressedPlayer ? { base: chain.pressedBase } : {}), place: [external.x, external.z], velocity: external.impact ?? [external.vx, external.vz], yaw: external.yaw, mass: external.mass, give: giveOf(), prepared: playerPrepared(onto[0], onto[1]) }, pressedPlayer ? { ...rules, absorb: Math.min(rules.absorb, chain.pressedAbsorb) } : rules)
        const bump: pure.Bump = { ...met, b: packed('player', met.b) }
        if (bump.closing <= 0 || bump.b.outcome.kind === 'none') return
        hit.add('player')
        stats.chains++
        stats.playerBumps++
        bumps.push({ time, a: from, b: 'player', at: onto, bump: { ...bump, a: bump.b, b: bump.a }, chain: { from, generation: through } })
      }
      for (const agent of agents) {
        const thrown = toppling[agent.id]
        if (!thrown || steps < toppleFrom[agent.id]!) continue
        toppleAt[agent.id] = toppleAt[agent.id]! + dt
        const state = pure.topplingAt(thrown, toppleAt[agent.id]!, chain)
        // it is down (or its steps are over): nothing of it is left to hit
        if (!state) toppling[agent.id] = null
        else throwAgainst(thrown, state, agent.x, agent.z, agent.yaw, agent.kind.mass, agent.id, generation[agent.id]! + 1)
      }
      const thrownPlayer = external?.toppling
      if (external && thrownPlayer) {
        const state = pure.topplingAt(thrownPlayer.fall, thrownPlayer.at, chain)
        if (state) throwAgainst(thrownPlayer.fall, state, thrownPlayer.from[0], thrownPlayer.from[1], external.yaw, external.mass, 'player', (thrownPlayer.generation ?? 0) + 1)
      }
    }
    steps++
    return bumps
  }
  /** A stumble's steps end: the body stands where they left it. */
  const endSteps = (agent: Pedestrian): void => {
    if (agent.shift[0] === 0 && agent.shift[1] === 0) return
    placeAt(agent.id, agent.x + agent.shift[0], agent.z + agent.shift[1])
    agent.shift = [0, 0]
  }

  // the flow in the host's loop: before each step of the engine, where the bodies went; every `every` steps the flow decides; then each body walks this step at the velocity it wants
  const pending: PedestrianBump[] = []
  let engineSteps = 0
  let spent = 0
  let frameMs = 0
  // the box under someone sliding off stays where it is and only its top runs, as a belt (what stands on a body is carried at that body's velocity); before the `actors`, so whoever walks sees it
  const removeTips = loop.add(
    {
      beforeStep: () => {
        for (let k = 0; k < lyingCount; k++) {
          const i = lyingIds[k]!
          const body = corpses[i]
          if (tipping[i] === null || body === null || body === undefined) continue
          const at = i * 7
          world.setPose(body, [tipAt[at]!, tipAt[at + 1]!, tipAt[at + 2]!], [tipAt[at + 3]!, tipAt[at + 4]!, tipAt[at + 5]!, tipAt[at + 6]!], true)
          const speed = Math.min(TIP_FASTEST, TIP_SPEED + TIP_HARDER * tipFor[i]!)
          world.setVelocity(body, [tipWay[0] * speed, 0, tipWay[2] * speed], NO_SPIN)
        }
      },
    },
    'crowd',
  )
  const removePhase = loop.add(
    {
      beforeStep: (h) => {
        const began = performance.now()
        readBodies()
        if (engineSteps++ % every === 0) pending.push(...tick(flowStep))
        for (let i = 0; i < agents.length; i++) {
          const agent = agents[i]!
          // (with the floor taken it goes low in `layDown`, as its box is made)
          if (agent.state !== 'fall' || risen[i]) setLow(i, false)
          else if (!N.lyingFloor) setLow(i, true)
          const toward = towardTarget(i, h)
          const sent: [number, number] | null = toward ? [toward[0], toward[1]] : null
          // a body the flow sends somewhere (the end of a stumble, a getting up) does not go through a body down either
          if (sent) offTheDown(i, sent, h)
          const walks = agent.state === 'walking' || agent.state === 'twist'
          // a body down lies inside its own corpse body: the engine does not sweep it until it is moved again
          if (!sent && agent.state === 'fall' && corpses[i] !== null) continue
          if (sent) world.moveCharacter(bodies[i]!, sent[0], sent[1], h)
          else world.moveCharacter(bodies[i]!, walks ? agent.vx : 0, walks ? agent.vz : 0, h)
        }
        spent += performance.now() - began
      },
    },
    'actors',
  )
  // once a frame, after the steps (the loop runs `afterSteps` of the `contacts` and `rules` phases only): where the bodies ended, for the drawing, and what the frame cost
  const removeRead = loop.add(
    {
      afterSteps: () => {
        readBodies()
        frameMs = spent
        spent = 0
      },
    },
    'contacts',
  )

  return {
    agents,
    street,
    behaviour,
    get time() {
      return steps * flowStep
    },
    stats,
    bumpRules: rules,
    step() {
      for (const complaint of complaints.splice(0)) options.onComplaint?.(complaint)
      return pending.splice(0)
    },
    get frameMs() {
      return frameMs
    },
    setExternal(next) {
      external = next
    },
    strike(id, blow) {
      const agent = agents[id]
      if (!agent) return null
      const way: readonly [number, number] = blow.from ? [agent.x - blow.from[0], agent.z - blow.from[1]] : (blow.away ?? [Math.sin(agent.yaw), Math.cos(agent.yaw)])
      const length = Math.hypot(way[0], way[1])
      const away: readonly [number, number] = length > 1e-9 ? [way[0] / length, way[1] / length] : [Math.sin(agent.yaw), Math.cos(agent.yaw)]
      const direction = pure.bumpFrameOf(away, agent.yaw)
      // the force: an impulse over the body's own mass (a spread each blow), or a plain energy; where it lands moves the body more or less
      const spread = 1 + (blowRandom() * 2 - 1) * blows.spread
      const roll = blowRandom()
      const impact = blow.impulse !== undefined ? pure.shoveEnergyOf(blow.impulse * spread, agent.kind.mass) : Math.max(0, blow.energy ?? 0)
      const knockedOut = blow.zone === 'head' && blow.impulse !== undefined && roll < knockoutChanceOf(impact, blows)
      const energy = blow.fell || knockedOut ? 1 : Math.min(1, impact * blows.zone[blow.zone ?? 'body'])
      const spin = blow.spin ?? 0
      // braced if it saw it coming (as at a bump); a body already stumbling stands on one leg; one with its back to it is caught turned
      const prepared = agent.distracted === 0 && agent.state === 'walking' && (!blow.from || sees(agent, blow.from[0], blow.from[1]))
      const base = agent.state === 'stagger' || agent.state === 'twist' ? 'one-leg' : pure.bumpBaseOf(Math.hypot(agent.vx, agent.vz), direction, prepared, rules)
      const balance: pure.ShoveBalance = { base, tiredness: 0 }
      const outcome = pure.bumpOutcomeOf(energy, direction, balance, spin, rules)
      const before = agent.reaction
      // the speed it changed by (`BumpReaction.kick`)
      const dv = blow.impulse !== undefined ? (blow.impulse * spread) / agent.kind.mass : energy * pure.SHOVE_RULES.fullSpeed
      react(agent, 'player', { outcome, request: { direction, cause: 'bump', energy, balance, spin, give: 1 }, kick: [away[0] * dv, away[1] * dv] }, false, true)
      return outcome.kind === 'none' ? 'none' : agent.reaction !== before ? outcome.kind : null
    },
    holdFor(id, seconds) {
      const agent = agents[id]
      if (!agent || agent.state === 'walking') return
      if (agent.state !== 'fall') {
        agent.hold = Math.max(agent.hold, seconds)
        return
      }
      const hold = seconds + stopAfter(agent)
      // the look at the other goes on past the fall, as long as it would have
      if (agent.lookAt !== null) agent.look = Math.max(0, agent.look + hold - agent.hold)
      agent.hold = hold
    },
    moveBy(id, dx, dz, turn = 0) {
      const agent = agents[id]
      if (!agent) return
      // moved while down: it is getting up there, its body leaves the floor it took
      if (agent.state === 'fall') {
        risen[id] = 1
        dropCorpse(id)
      }
      agent.yaw += turn
      if (turn !== 0) turning[id] = 1
      placeAt(id, agent.x + dx, agent.z + dz)
    },
    lieAt(id, footprint) {
      if (agents[id]?.state !== 'fall') return
      if (footprint === 'standing') {
        risen[id] = 1
        dropCorpse(id)
      } else {
        lieGiven[id] = footprint && quantized(footprint)
        risen[id] = 0
      }
    },
    footprintOf,
    heightOf,
    pinned,
    numbers: N,
    dispose() {
      removeTips()
      removePhase()
      removeRead()
      for (let i = 0; i < agents.length; i++) dropCorpse(i)
      for (const body of bodies) world.removeCharacter(body)
      bodies.length = 0
      pending.length = 0
      complaints.length = 0
    },
  }
}
