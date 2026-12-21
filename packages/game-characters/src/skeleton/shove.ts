import type { FootMove, Stepping } from './stepping'

/**
 * The shove (owner, 2026-12-20: "ele tomando o empurrão tbm não está legal"): what a two-handed push does to a body, one contract for the player's shove and a body's. Pure data and
 * arithmetic, no drawing: `shoveOutcomeOf` answers whether the body stands firm, stumbles (and how many steps it takes to catch itself) or falls (and how); `shoveRecoveryOf` is the stumble
 * as a stepping plan (`Stepping`: real steps, the planted foot stays where it was put) with the arms that open for balance and the trunk that goes back and returns; `falls.ts` makes the
 * fall (`fallOf` and `staggerOf` of the cause `shove`).
 *
 * Nothing here is measured: no source opened gives a push's threshold for a game body, so every number of `SHOVE_RULES` is CHOSEN and one exported object a game patches. What is reused
 * is the shape of the answer: a body pushed off its balance takes steps in the way it is pushed (a stepping reaction) until it recovers, and falls when it runs out of base.
 */

/** How the body stands when it is pushed: `guard` (braced, the feet apart along the line of the push), `standing` (at ease), `one-leg` (its weight on one foot: a kick, a check), `turned` (its back to the one who pushes: not braced), `running` (a runner that braces for what it sees: no double support to plant in guard, no better margin than a body at ease). */
export type ShoveBase = 'guard' | 'standing' | 'one-leg' | 'turned' | 'running'

/** What the body brings to the push: how it stands and how tired it is (0 fresh to 1 spent: `FightVitals.tiredness()`). */
export type ShoveBalance = { readonly base: ShoveBase; readonly tiredness: number }

/** What a shove does to a body: it stands firm (`resist`), stumbles (`stagger`) or falls (`fall`). */
export type ShoveKind = 'resist' | 'stagger' | 'fall'

/** The numbers of a shove (all CHOSEN: see the file's comment). */
export type ShoveRules = {
  /**
   * The energy (0 to 1, `shoveEnergyOf`) a body takes without falling, by how it stands: braced against the push it takes more than at ease, on one foot or turned away far less.
   */
  readonly margin: Readonly<Record<ShoveBase, number>>
  /** The margin's share by where the push throws the body, from its own feet: straight back (a long base, the feet one behind the other), to the side (a narrow one), forward (pushed from behind: nothing under it ahead). */
  readonly direction: { readonly back: number; readonly side: number; readonly forward: number }
  /** Share of the margin a spent body loses (at tiredness 1). */
  readonly tiredCut: number
  /** A body in guard whose push is under this share of its margin plants its feet and stands firm (`resist`). */
  readonly resistBelow: number
  /** The push over its margin (the ratio) up to which the body takes 1 step, then 2; past the second it takes `maxSteps`. */
  readonly stepsUpTo: readonly [number, number]
  readonly maxSteps: number
  /** The ratio from which a fall goes on from the seat onto the back (a hard shove). */
  readonly flatFrom: number
  /** A push throws the body backwards (to a side) when the way's depth is at least this share of its width (`shoveWayOf`). */
  readonly backShare: number
  /** The push, as a speed the body is given (m/s), that is a full shove (energy 1): `shoveEnergyOf` is the speed the impulse gives the body over this. */
  readonly fullSpeed: number
  /** The first step's start after the push, the swing of each step and the closing of the feet (seconds), the length of a step at full push (metres) and its least (a shuffle). */
  readonly stepStart: number
  readonly swing: number
  readonly closing: number
  readonly stepLength: number
  readonly stepLeast: number
  /** How far the pelvis drops over the feet as the body catches itself (metres: the knees give; a pelvis that goes ahead of a planted foot on straight legs pulls the foot along). */
  readonly crouch: number
  /** The arms that open for balance and the trunk that goes back, at the peak (degrees by `joint.axis`, both sides). */
  readonly arms: Readonly<Record<string, number>>
  readonly trunk: Readonly<Record<string, number>>
  /** The trunk's and the arms' weight: up in `rise` s, held until the last step starts, down in `settle` s after the feet close (seconds). */
  readonly rise: number
  readonly settle: number
  /** The body standing firm: how far it sways back (degrees of the trunk, at most) and for how long (seconds). */
  readonly resistSway: number
  readonly resistSeconds: number
}

/** The numbers of a shove, chosen (a game patches this object). */
export const SHOVE_RULES: ShoveRules = Object.freeze({
  margin: Object.freeze({ guard: 0.7, standing: 0.5, 'one-leg': 0.28, turned: 0.32, running: 0.5 }),
  direction: Object.freeze({ back: 1, side: 0.8, forward: 0.62 }),
  tiredCut: 0.4,
  resistBelow: 0.4,
  stepsUpTo: Object.freeze([0.5, 0.8] as const),
  maxSteps: 3,
  flatFrom: 1.6,
  backShare: 0.8,
  fullSpeed: 2,
  stepStart: 0.1,
  swing: 0.3,
  closing: 0.3,
  stepLength: 0.34,
  stepLeast: 0.14,
  crouch: 0.04,
  arms: Object.freeze({ 'shoulder.flexion': 20, 'shoulder.abduction': 62, 'shoulder.internalRotation': -12, 'elbow.flexion': 30 }),
  trunk: Object.freeze({ 'lumbar.flexion': -10, 'thoracic.flexion': -7, 'neck.flexion': 6 }),
  rise: 0.16,
  settle: 0.3,
  resistSway: 7,
  resistSeconds: 0.7,
})

/**
 * The energy of a shove (0 to 1): the speed the impulse (N s: `PhysicsController.push`) gives a body of `mass` kg, over the full shove's (`SHOVE_RULES.fullSpeed`). A shove of the same
 * impulse moves a light body more than a heavy one.
 */
export const shoveEnergyOf = (impulse: number, mass: number, rules: ShoveRules = SHOVE_RULES): number => {
  if (!(impulse > 0) || !(mass > 0)) return 0
  return Math.min(1, impulse / mass / rules.fullSpeed)
}

/** Where the push throws the body, in its own frame (x its left, z its front), as a unit vector; the way ahead when it is no push at all. */
export const shoveWayOf = (direction: readonly [number, number]): readonly [number, number] => {
  const length = Math.hypot(direction[0], direction[1])
  return length < 1e-9 ? [0, -1] : [direction[0] / length, direction[1] / length]
}

/** Which way a push throws the body from its feet: back (mostly backwards), forward (from behind) or to the `left` or `right` side. */
export type ShoveSide = 'back' | 'forward' | 'left' | 'right'
export const shoveSideOf = (direction: readonly [number, number], rules: ShoveRules = SHOVE_RULES): ShoveSide => {
  const [x, z] = shoveWayOf(direction)
  if (z < 0 && -z >= Math.abs(x) * rules.backShare) return 'back'
  if (z > 0 && z >= Math.abs(x)) return 'forward'
  return x >= 0 ? 'left' : 'right'
}

/** The margin's share by where the push goes (`SHOVE_RULES.direction`): the side's at a push across the feet, more toward the back, less toward the front, continuous between. */
export const shoveDirectionShareOf = (direction: readonly [number, number], rules: ShoveRules = SHOVE_RULES): number => {
  const z = shoveWayOf(direction)[1]
  const share = rules.direction
  return z <= 0 ? share.side + (share.back - share.side) * -z : share.side - (share.side - share.forward) * z
}

/** What a shove does to the body: what it does, the push over its margin (`ratio`: under 1 the body keeps its feet), how many steps it takes (0 standing firm or falling) and, falling, how hard. */
export type ShoveOutcome = {
  readonly kind: ShoveKind
  readonly ratio: number
  readonly margin: number
  readonly steps: number
  readonly hard: boolean
  readonly side: ShoveSide
}

/**
 * What a shove of `energy` (0 to 1) throwing the body `direction` (its own frame) does to a body that stands as `balance` says: the margin is the base's, by the way it is pushed
 * (`shoveDirectionShareOf`) and by how tired it is; the push over it is the ratio. A body in guard under `resistBelow` of it stands firm; under 1 it stumbles, taking 1 to `maxSteps` steps by the
 * ratio; at 1 or over it falls, and from `flatFrom` goes on to its back.
 */
export const shoveOutcomeOf = (energy: number, direction: readonly [number, number], balance: ShoveBalance = { base: 'standing', tiredness: 0 }, rules: ShoveRules = SHOVE_RULES): ShoveOutcome => {
  const tired = Math.min(1, Math.max(0, balance.tiredness))
  const margin = rules.margin[balance.base] * shoveDirectionShareOf(direction, rules) * (1 - rules.tiredCut * tired)
  const ratio = Math.max(0, energy) / margin
  const side = shoveSideOf(direction, rules)
  if (ratio >= 1) return { kind: 'fall', ratio, margin, steps: 0, hard: ratio >= rules.flatFrom, side }
  if (balance.base === 'guard' && ratio < rules.resistBelow) return { kind: 'resist', ratio, margin, steps: 0, hard: false, side }
  const steps = ratio < rules.stepsUpTo[0] ? 1 : ratio < rules.stepsUpTo[1] ? 2 : rules.maxSteps
  return { kind: 'stagger', ratio, margin, steps, hard: false, side }
}

/** The stumble of a shove as the body plays it: the steps (a plan in the body's starting frame), the arms and the trunk laid over its pose, and when they come and go. */
export type ShoveRecovery = {
  readonly steps: Stepping
  /** How many steps the body takes (the feet close after the last, on top of them). */
  readonly count: number
  /** The foot that steps first. */
  readonly first: 'L' | 'R'
  readonly arms: Readonly<Record<string, number>>
  readonly trunk: Readonly<Record<string, number>>
  /** The pose layer's weight: 0 to 1 in `rise` s, held until `holdUntil`, 0 again by `end` (seconds from the push). */
  readonly rise: number
  readonly holdUntil: number
  readonly end: number
}

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** The weight (0 to 1) of the arms and the trunk of a recovery `seconds` after the push. */
export const shoveLayerWeightAt = (recovery: ShoveRecovery, seconds: number): number =>
  seconds <= 0 || seconds >= recovery.end ? 0 : seconds < recovery.rise ? smooth(seconds / recovery.rise) : seconds <= recovery.holdUntil ? 1 : 1 - smooth((seconds - recovery.holdUntil) / (recovery.end - recovery.holdUntil))

/**
 * The stumble a body takes to catch itself: `count` steps in the way it is pushed (`direction`, its own frame), `length` metres each, then the feet close. A push mostly back takes passing steps
 * (the feet go one past the other, each farther than the last, as in a step back); one mostly to a side takes side steps (the foot on that side steps out, the other follows it), as in a
 * step aside. The first foot steps `stepStart` s after the push and each swing is `swing` s, so the legs are solved as any stepping plan's (`steppingKeysOf`): a planted foot stays put.
 */
export const shoveStepsOf = (direction: readonly [number, number], count: number, length: number, rules: ShoveRules = SHOVE_RULES): { readonly plan: Stepping; readonly first: 'L' | 'R' } => {
  const [wx, wz] = shoveWayOf(direction)
  const n = Math.max(1, Math.min(rules.maxSteps, Math.round(count)))
  const moves: FootMove[] = []
  const side = shoveSideOf(direction, rules)
  const sideways = side === 'left' || side === 'right'
  // side steps: the foot on the side it goes to leads; back or forward steps: the right foot first (as `stepBackOf`)
  const first: 'L' | 'R' = sideways ? (side === 'left' ? 'L' : 'R') : 'R'
  const other: 'L' | 'R' = first === 'L' ? 'R' : 'L'
  const at = { L: [0, 0] as [number, number], R: [0, 0] as [number, number] }
  let from = rules.stepStart
  for (let k = 0; k < n; k++) {
    const foot = k % 2 === 0 ? first : other
    // passing steps: the foot goes to (k + 1) lengths; side steps: the feet leapfrog by half-pairs, each landing level with or beyond the other
    const reach = sideways ? Math.floor(k / 2) + 1 : k + 1
    const target: [number, number] = [wx * length * reach, wz * length * reach]
    moves.push({ foot, from, to: from + rules.swing, by: [target[0] - at[foot][0], target[1] - at[foot][1]], turn: 0, lift: 0.04 })
    at[foot] = target
    from += rules.swing
  }
  // the feet close: the foot that lags comes level with the one that went farthest
  const far = Math.hypot(at.L[0], at.L[1]) >= Math.hypot(at.R[0], at.R[1]) ? at.L : at.R
  const lagging = far === at.L ? 'R' : 'L'
  const gap = [far[0] - at[lagging][0], far[1] - at[lagging][1]] as const
  if (Math.hypot(gap[0], gap[1]) > 1e-6) {
    moves.push({ foot: lagging, from, to: from + rules.closing, by: [gap[0], gap[1]], turn: 0, lift: 0.04 })
    from += rules.closing
  }
  const duration = from
  const shift: [number, number] = [far[0], far[1]]
  return { plan: { duration, pelvis: { from: 0, to: duration, shift, turn: 0, held: -rules.crouch }, moves }, first }
}

/**
 * The recovery of a shove that does not fell the body: its steps (`shoveStepsOf`, `outcome.steps` of them, shorter for a push nearer its margin's low end), the arms that open and the trunk
 * that goes back (their peak a share of the full by the ratio), held until the last step starts and gone a `settle` after the feet close. Null for a body that falls or stands firm.
 */
export const shoveRecoveryOf = (direction: readonly [number, number], outcome: ShoveOutcome, rules: ShoveRules = SHOVE_RULES): ShoveRecovery | null => {
  if (outcome.kind !== 'stagger') return null
  // each count has its own step length (the clip of a plan is cached by the way and the count): 1 step is a shuffle, `maxSteps` a full stride
  const length = rules.stepLeast + ((rules.stepLength - rules.stepLeast) * outcome.steps) / rules.maxSteps
  const { plan, first } = shoveStepsOf(direction, outcome.steps, length, rules)
  const share = 0.5 + 0.5 * Math.min(1, outcome.ratio)
  const scaled = (angles: Readonly<Record<string, number>>): Record<string, number> => Object.fromEntries(Object.entries(angles).map(([name, value]) => [name, value * share]))
  const lastStart = plan.moves.length > 0 ? plan.moves[plan.moves.length - 1]!.from : plan.duration
  return { steps: plan, count: outcome.steps, first, arms: scaled(rules.arms), trunk: oriented(scaled(rules.trunk), direction), rise: rules.rise, holdUntil: lastStart, end: plan.duration + rules.settle }
}

/** The trunk goes back along a push from the front and forward along one from behind: the flexion's sign follows the push's depth (a push across the feet leans it a little back). */
const oriented = (trunk: Record<string, number>, direction: readonly [number, number]): Record<string, number> => {
  const z = shoveWayOf(direction)[1]
  // z < 0 thrown back: the trunk back (the rules' angles); z > 0 forward: the other way; across: half of it
  const sign = z <= -0.2 ? 1 : z >= 0.2 ? -1 : 0.5
  return Object.fromEntries(Object.entries(trunk).map(([name, value]) => [name, value * sign]))
}

/**
 * The sway of a body that stands firm: the trunk goes back (degrees by `joint.axis`) and returns over `resistSeconds`; `weight` 0 to 1 at `seconds` after the push. The feet stay.
 */
export const shoveResistAt = (seconds: number, rules: ShoveRules = SHOVE_RULES): { readonly weight: number; readonly angles: Readonly<Record<string, number>> } => {
  const u = seconds / rules.resistSeconds
  const weight = u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2
  const sway = rules.resistSway
  return { weight, angles: { 'lumbar.flexion': -sway * 0.6, 'thoracic.flexion': -sway * 0.4, 'neck.flexion': sway * 0.3 } }
}

/** The `n` equal sectors a way is rounded to (a plan's clip is solved once for each sector and count: a body does not need a clip per angle). Sector 0 is straight ahead (+z), going to the body's left. */
export const SHOVE_SECTORS = 8
export const shoveSectorOf = (direction: readonly [number, number]): number => {
  const [x, z] = shoveWayOf(direction)
  const turn = Math.atan2(x, z)
  return ((Math.round((turn / (2 * Math.PI)) * SHOVE_SECTORS) % SHOVE_SECTORS) + SHOVE_SECTORS) % SHOVE_SECTORS
}
/** The unit way of sector `index` (`shoveSectorOf`). */
export const shoveSectorWay = (index: number): readonly [number, number] => {
  const turn = (index / SHOVE_SECTORS) * 2 * Math.PI
  return [Math.sin(turn), Math.cos(turn)]
}

/**
 * The steps of a stumble of `count` steps toward sector `sector` (`shoveSectorWay`): what a body solves once per way and count and plays for any push rounded to that sector (a shove's or a
 * bump's: the steps' length depends on the count alone, `shoveRecoveryOf`), so the clip and where it leaves the body are the same for every push of that sector and count.
 */
export const shoveSectorPlanOf = (sector: number, count: number, rules: ShoveRules = SHOVE_RULES): Stepping => {
  const way = shoveSectorWay(sector)
  const outcome: ShoveOutcome = { kind: 'stagger', ratio: count / rules.maxSteps, margin: 1, steps: count, hard: false, side: shoveSideOf(way, rules) }
  return shoveRecoveryOf(way, outcome, rules)!.steps
}

/**
 * The push of a body at another (owner, 2026-12-20: "os NPCs lutadores também podem empurrar para abrir distância quando estão colados"): the impulse (N s) a shove gives, by who throws it, and when
 * a body in a fight throws one. Chosen: the player's is a firm two-handed push, a trained fighter's is as firm, an untrained one's is weaker.
 */
export const SHOVE_NPC = Object.freeze({
  /** The impulse of a shove (N s): 90 N s on 75 kg is 1.2 m/s, 0.6 of `fullSpeed`. */
  impulse: Object.freeze({ player: 90, fighter: 85, untrained: 45 }),
  /** A body this close to the one it fights (metres, place to place) may push it away instead of striking. */
  closeBelow: 0.6,
  /** The one it pushes is in its front: within this angle (degrees) of where it faces. */
  frontWithin: 45,
  /** Seconds between its shoves, and the chance a time it may (rolled once a decision). */
  cooldown: 4,
  chance: 0.5,
})
export type NpcShoveRules = typeof SHOVE_NPC

/** What a body weighs when it decides to shove: how close the other is, where, what it is busy with, how long since its last shove, whether it has the breath, a roll (0 to 1) and who it is. */
export type NpcShoveInput = {
  readonly distance: number
  /** Where the other is from the body's front, degrees (positive or negative). */
  readonly bearing: number
  readonly busy: boolean
  readonly since: number
  readonly canAfford: boolean
  readonly roll: number
  readonly temperament: 'fighter' | 'untrained' | 'other'
}
/** Whether a body in a fight shoves the one pressed against it now: only a fighter or an untrained one, the other close and ahead, nothing else playing, rested and not just after the last; then by chance. */
export const npcWantsShove = (input: NpcShoveInput, rules: NpcShoveRules = SHOVE_NPC): boolean =>
  input.temperament !== 'other' && input.distance < rules.closeBelow && Math.abs(input.bearing) <= rules.frontWithin && !input.busy && input.since >= rules.cooldown && input.canAfford && input.roll < rules.chance
