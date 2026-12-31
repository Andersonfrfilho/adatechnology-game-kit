import { skeleton } from '@adatechnology/game-characters'

import { DOWN_BODY_SIZE, downBodyOf, downTrunkOf, isKnockedDown } from './down-body'
import type { DownBodies } from './down-body'
import { FALL_SIDE } from './fall-side'
import { SALT, unit } from './identity'
import type { CrowdStore } from './store'
import { BALANCE } from './types'
import type { CrowdImpact, CrowdType, Region } from './types'

/**
 * What a round does to the body it hits besides the damage (owner, 2026-12-23): the part it hit jerks the way it goes (`skeleton.hitFlinch` of game-characters, kept in `store.flinch`), a hard one
 * or several in a short time make it stagger or fall (the crowd's own balance), and a body that goes down of it goes down the way it was hit. All of it is written when the round lands; an agent
 * nobody shoots costs one comparison a step.
 *
 * The strength of a round is the geometric mean of its energy and its momentum over a 9x19's (7.5 g at 365 m/s: 500 J, 2.74 N s; `calibers.json` of game-weapons): 0.5 for a 00 buck pellet, 2.1 for
 * a 5.56, 4.4 for a 7.62x51, 22 for a .50 BMG. A bullet does not push 75 kg (2.74 N s: 4 cm/s): no velocity is given to the body. What is below is its reaction, DESIGN VALUES with no source.
 */
export type HitReactionRules = {
  /** Seconds over which hits add up (the shock fades by `e` in each). */
  readonly shockSeconds: number
  /** The shock that makes a body of 75 kg and stability 1 stagger, and the one that fells it. */
  readonly stagger: number
  readonly fall: number
  /** The shock in a leg that takes it from under the body. */
  readonly legFall: number
  /** Share of a hit's strength that shakes the body, by region (`Region`). */
  readonly shock: readonly [number, number, number, number, number, number]
  /** How much a leg gives under a stagger, 0 to 1. */
  readonly buckle: number
  /** m/s: how much of the side a body goes down to is the way the round went, against its own motion; for a hit in a leg; and the side of the body that was hit. */
  readonly lean: number
  readonly legLean: number
  readonly side: number
  /** The flinch of two hits alike differs by this much (±, of its size), by the agent and the step. */
  readonly spread: number
}

export const HIT_REACTION_DEFAULTS: HitReactionRules = Object.freeze({
  shockSeconds: 0.6,
  stagger: 1.6,
  fall: 12,
  legFall: 3,
  shock: Object.freeze([0.8, 1, 0.5, 0.5, 1.3, 1.3] as const),
  buckle: 0.5,
  lean: 1.6,
  legLean: 0.6,
  side: 0.8,
  spread: 0.15,
})

const REFERENCE_JOULES = 500
const REFERENCE_MOMENTUM = 2.74
const REFERENCE_MASS = 75
/** Grams of a round whose mass nobody says (a 9 mm's; a rifle's of the same energy is half that). */
const DEFAULT_GRAMS = 7.5

/** The strength of a round of `joules` and `grams` (`HitReactionRules`): 1 for a 9x19 at the muzzle. */
export const hitStrengthOf = (joules: number, grams: number = DEFAULT_GRAMS): number => {
  if (!(joules > 0)) return 0
  const momentum = Math.sqrt((2 * joules * grams) / 1000)
  return Math.sqrt((joules / REFERENCE_JOULES) * (momentum / REFERENCE_MOMENTUM))
}

/** What a hit asks of the body: nothing, to lose the blow it was throwing, a stagger or a fall (with how far past its threshold it is). */
export type HitOutcome = { readonly kind: 'none' | 'check' | 'stagger' | 'fall'; readonly score: number }
const NOTHING: HitOutcome = { kind: 'none', score: 0 }

/** Whether the last hit of agent `i` landed since the last step (`store.hitLeft` full). */
export const isJustHit = (store: CrowdStore, i: number): boolean => store.hitLeft[i] === skeleton.FLINCH_SECONDS

/** Seconds since the last hit of agent `i`; meaningless without one (`hitLeft` 0). */
export const hitSecondsOf = (store: CrowdStore, i: number): number => skeleton.FLINCH_SECONDS - store.hitLeft[i]!

export type HitReactionParams = { readonly store: CrowdStore; readonly agent: number; readonly region: Region; readonly impact: CrowdImpact; readonly type: CrowdType; readonly radius: number; readonly step: number; readonly rules: HitReactionRules; /** Where the parts of a body knocked down are. */ readonly bodies: DownBodies; /** Seconds the crowd's rise lasts (`CrowdBalanceOptions.getUpSeconds`). */ readonly riseSeconds: number }

/** The way to the floor in the frame of a body that lies as each side (`FALL_SIDE`) leaves it: on its back, on its left, on its right (the end of each knockout clip); on its hands; in the air, none. */
const DOWN = { [FALL_SIDE.back]: { x: 0, z: -1 }, [FALL_SIDE.left]: { x: 1, z: 0 }, [FALL_SIDE.right]: { x: -1, z: 0 }, [FALL_SIDE.front]: { x: 0, z: 1 } } as Readonly<Record<number, { readonly x: number; readonly z: number }>>
const PRONE = { x: 0, z: 1 }
const NOWHERE = { x: 0, z: 0 }
/** Shares of the rise: the body has rolled over from the side it lay on; its trunk is up. */
const ROLLED = 0.08
const TRUNK_UP = 0.45

/** The way to the floor for agent `i` (`FlinchHit.down`), or undefined for one whose trunk is up. */
const downOf = (store: CrowdStore, i: number, riseSeconds: number): { readonly x: number; readonly z: number } | undefined => {
  const balance = store.balance[i]
  if (balance === BALANCE.THROWN) return NOWHERE
  const risen = balance === BALANCE.GETTING_UP ? store.balanceTimer[i]! / riseSeconds : 0
  if ((balance !== BALANCE.FALLEN && balance !== BALANCE.GETTING_UP) || risen > TRUNK_UP) return undefined
  return risen > ROLLED ? PRONE : (DOWN[store.fallSide[i]!] ?? DOWN[FALL_SIDE.back]!)
}

const points = new Float64Array(DOWN_BODY_SIZE)
const trunk: [number, number, number] = [0, 0, 0]

/** How many times what fells it the round that kills agent `i` is, with the rest of its load (`CrowdImpact.volley`) and the shock it already had: the rest goes in all round it, as in a trunk. */
export const deathBlowOf = (store: CrowdStore, i: number, impact: CrowdImpact, type: CrowdType, rules: HitReactionRules): number => {
  const others = ((impact.volley ?? 1) - 1) * Math.max(0, impact.strength) * (REFERENCE_MASS / (store.mass[i]! || REFERENCE_MASS))
  const firmness = (type.balance?.stability ?? 1) * store.stability[i]!
  return (store.hitShock[i]! + (others * (type.hitReaction?.shock ?? 1)) / Math.max(1e-6, firmness)) / rules.fall
}

/** Writes the hit into the store (its flinch, its shock, the way it tips the body) and answers what it asks of the balance. */
export const reactToHit = ({ store, agent: i, region, impact, type, radius, step, rules, bodies, riseSeconds }: HitReactionParams): HitOutcome => {
  const at = i * skeleton.FLINCH_SIZE
  const since = hitSecondsOf(store, i)
  const { flinch } = store
  skeleton.settleFlinch(flinch, at, since, flinch, at)
  const c = Math.cos(store.renderYaw[i]!)
  const s = Math.sin(store.renderYaw[i]!)
  const [dx, dy, dz] = impact.direction
  const flat = dx * dx + dz * dz
  // how far off the body's axis the round passes, seen from above
  let px = impact.point[0] - store.x[i]!
  let pz = impact.point[2] - store.z[i]!
  if (isKnockedDown(store, i)) {
    // one that lies: off the middle of its trunk, which is not where it stood
    downBodyOf(store, i, bodies, points)
    downTrunkOf(points, trunk)
    px -= trunk[0]
    pz -= trunk[2]
  }
  const along = flat > 1e-9 ? (px * dx + pz * dz) / flat : 0
  const offX = px - dx * along
  const offZ = pz - dz * along
  const clamp = (v: number): number => Math.max(-1, Math.min(1, v))
  const mass = (store.mass[i]! || REFERENCE_MASS) / REFERENCE_MASS
  const identity = store.identity[i]!
  const strength = Math.max(0, impact.strength) / mass
  const size = skeleton.flinchShareOf(strength) * (type.hitReaction?.flinch ?? 1) * (1 + rules.spread * (2 * unit(identity, step, SALT.FLINCH) - 1))
  const left = clamp((c * offX - s * offZ) / radius)
  // the side it was hit on, and either for a hit in the middle
  const side = (Math.abs(left) > 0.2 ? left > 0 : unit(identity, step, SALT.BUCKLE) < 0.5) ? 1 : -1
  // the way of the round in the frame of the body as it is: one that lies has its front, or its side, to the sky
  const down = downOf(store, i, riseSeconds)
  const bx = c * dx - s * dz
  const bz = s * dx + c * dz
  skeleton.hitFlinch(flinch, at, {
    region,
    x: down?.x ? -down.x * dy : bx,
    z: down?.z ? -down.z * dy : bz,
    twist: clamp((offZ * dx - offX * dz) / radius),
    side,
    share: clamp(size),
    ...(type.hitReaction?.numb ? { isNumb: true } : {}),
    ...(down ? { down, isBraced: down === PRONE } : {}),
  })

  const isLeg = region >= 4
  store.hitX[i] = dx * (isLeg ? rules.legLean : rules.lean)
  store.hitZ[i] = dz * (isLeg ? rules.legLean : rules.lean)
  store.hitSide[i] = rules.side * (region === 2 || region === 4 ? 1 : region === 3 || region === 5 ? -1 : left)
  const kept = store.hitLeft[i]! > 0 ? store.hitShock[i]! * Math.exp(-since / rules.shockSeconds) : 0
  const firmness = (type.balance?.stability ?? 1) * store.stability[i]!
  const shock = kept + (strength * rules.shock[region] * (type.hitReaction?.shock ?? 1)) / Math.max(1e-6, firmness)
  store.hitShock[i] = shock
  store.hitLeft[i] = skeleton.FLINCH_SECONDS
  if (store.balance[i] !== BALANCE.STANDING && store.balance[i] !== BALANCE.STAGGERING) return NOTHING
  const fall = isLeg ? rules.legFall : rules.fall
  // a leg that feels no pain carries the body until it breaks (the crowd fells it then)
  if (shock >= fall && !(isLeg && type.hitReaction?.numb)) return { kind: 'fall', score: shock / fall }
  // without pain nothing short of a fall makes it stagger
  if (shock < rules.stagger) return NOTHING
  if (type.hitReaction?.numb) return { kind: 'check', score: shock / rules.stagger }
  // the knee of that side gives under it
  if (!isLeg) skeleton.buckleFlinch(flinch, at, side > 0 ? 'L' : 'R', rules.buckle * (type.hitReaction?.flinch ?? 1))
  return { kind: 'stagger', score: shock / rules.stagger }
}

/** The jerk of agent `i` bumped by another body, `share` 0 to 1, the way its push goes: the trunk is carried off and the head is left behind, turned by `twist` (-1 to 1: the shoulder that was met goes back). It wounds nothing and asks nothing of the balance. */
export const jerkOfShove = (store: CrowdStore, i: number, share: number, twist = 0): void => {
  const speed = Math.hypot(store.pushX[i]!, store.pushZ[i]!)
  if (speed < 1e-6 || share <= 0) return
  const at = i * skeleton.FLINCH_SIZE
  skeleton.settleFlinch(store.flinch, at, hitSecondsOf(store, i), store.flinch, at)
  const c = Math.cos(store.renderYaw[i]!)
  const s = Math.sin(store.renderYaw[i]!)
  const [dx, dz] = [store.pushX[i]! / speed, store.pushZ[i]! / speed]
  const x = c * dx - s * dz
  skeleton.hitFlinch(store.flinch, at, { region: 1, x, z: s * dx + c * dz, twist, side: x >= 0 ? 1 : -1, share: Math.min(1, share) })
  store.hitLeft[i] = skeleton.FLINCH_SECONDS
}

/** The flinch of agent `i` as it is now, for the body that leaves the store (a corpse), or undefined when nothing hit it lately. */
export const flinchOf = (store: CrowdStore, i: number): readonly number[] | undefined => {
  if (store.hitLeft[i]! <= 0) return undefined
  const out = new Array<number>(skeleton.FLINCH_SIZE).fill(0)
  skeleton.settleFlinch(store.flinch, i * skeleton.FLINCH_SIZE, hitSecondsOf(store, i), out, 0)
  return out
}

/** Under this much sideways (m/s) a hit does not say which side of a body going forward it falls to. */
const SIDE_SPOKEN = 0.05

/**
 * The side (`FALL_SIDE`) a body felled by its last hit goes down to: its own motion `(wx, wz)`, the way the round went and the side of it that was hit, together. A body that stands goes the way
 * of the round; one that runs is carried on by its run (a bullet does not stop 75 kg) and goes down on the side that was hit. There is no limp fall face first (`KNOCKOUT_CLIPS`): forward is a side.
 */
export const hitFallSideOf = (store: CrowdStore, i: number, wx: number, wz: number): number => {
  const c = Math.cos(store.renderYaw[i]!)
  const s = Math.sin(store.renderYaw[i]!)
  const x = wx + store.hitX[i]!
  const z = wz + store.hitZ[i]!
  const bx = c * x - s * z + store.hitSide[i]!
  const bz = s * x + c * z
  if (bz >= 0 && Math.abs(bx) < SIDE_SPOKEN) return unit(store.identity[i]!, 0, SALT.FALL_SIDE) < 0.5 ? FALL_SIDE.left : FALL_SIDE.right
  return FALL_SIDE[skeleton.knockoutSideOf([bx, bz])]
}
