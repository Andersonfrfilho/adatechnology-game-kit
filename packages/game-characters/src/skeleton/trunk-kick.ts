import type { AimRegion } from './aim-region'
import { createGive, giveWeightAt } from './give'
import type { GiveKey } from './give'
import type { KickKind } from './kicks'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'
import type { FootMove, Stepping } from './stepping'

/**
 * What a kick to the trunk does to a body that stays on its feet (owner, 2026-12-25: she bowed to who kicked her, the arms stretched behind). It depends on where it lands and on the way it goes:
 * - `thrown` (the chest, the ribs, a roundhouse wherever on the trunk, anything from behind): the shoulders go with the blow, away from who kicks, the head stays behind for an instant and then comes along, the arms
 *   fly the other way, and the body steps with the blow to stay up;
 * - `folded` (the belly, the hips): the hips go back with the blow and the trunk folds over it, the arms coming to the front.
 *
 * An arm at rest hangs along the trunk: a trunk that folds takes it behind the body, which is what a fold made for a body in its guard did to one that was not. The arms are so taken to a place of their own
 * here, by how much they are at rest. Nothing is measured: the sizes of `TRUNK_KICK` are CHOSEN, to be read at a glance.
 */

export type TrunkKickWay = 'thrown' | 'folded'
export type TrunkKick = {
  readonly how: TrunkKickWay
  /** The way the body is thrown, along the floor, unit, in its own frame (x its left, z its front). */
  readonly way: readonly [number, number]
  /** How much of it shows, 0 to 1. */
  readonly share: number
}

type Shares = Readonly<Record<string, number>>
type TrunkKickSizes = {
  /** How far the hips go with the blow and down, shares of the hip height. */
  readonly along: number
  readonly drop: number
  /** Degrees: the trunk's lean with the blow (shared by its joints), its fold whatever the way, the head's against it. */
  readonly lean: number
  readonly fold: Shares
  readonly head: number
  /** Where the arms at rest go (degrees, both sides): `arms` as they are, `ahead` against the blow by how much of it goes back. */
  readonly arms: Shares
  readonly ahead: number
  readonly body: readonly GiveKey[]
  readonly heads: readonly GiveKey[]
  readonly armed: readonly GiveKey[]
}

export const TRUNK_KICK: Readonly<Record<TrunkKickWay, TrunkKickSizes>> = Object.freeze({
  thrown: {
    along: 0.04,
    drop: 0.045,
    lean: 26,
    fold: {},
    head: 44,
    arms: { 'shoulder.abduction': 26, 'elbow.flexion': 38 },
    ahead: 46,
    body: [[0.2, 1], [0.5, 0.45], [1, 0]],
    heads: [[0.14, 1], [0.34, -0.3], [0.75, 0]],
    armed: [[0.32, 1], [0.95, 0]],
  },
  folded: {
    along: 0.13,
    drop: 0.075,
    lean: 0,
    fold: { 'pelvis.flexion': 8, 'lumbar.flexion': 24, 'thoracic.flexion': 18, 'neck.flexion': 10 },
    head: 0,
    // the wrists over the belly, a hand's thickness off the one the hurt takes there
    arms: { 'shoulder.flexion': 20, 'shoulder.abduction': 20, 'shoulder.internalRotation': 50, 'elbow.flexion': 100 },
    ahead: 0,
    body: [[0.32, 1], [0.65, 0.6], [1.1, 0]],
    heads: [],
    armed: [[0.6, 1], [1.1, 0]],
  },
})
const LEAN_SHARES: Shares = { lumbar: 0.45, thoracic: 0.55 }
const HEAD_SHARES: Shares = { neck: 0.6, head: 0.4 }
/** Seconds the trunk, the head and the arms take to be all the way there: the arms come late. */
const RISE = { body: 0.13, head: 0.1, arms: 0.17 } as const
export const TRUNK_KICK_SECONDS = 1.1
/** What a body that fights shows of it. */
export const TRUNK_KICK_TRAINED = 0.68

/** How much of the way of a roundhouse is across the body it lands on, from the side of the leg that throws it. */
const ROUND_ACROSS = 0.88

/**
 * The reaction to a kick of `kind` thrown with the kicker's `leg`, that lands on `region` of a body, `away` the way from who kicks to it (unit, the body's own frame); null for a sweep and the legs, which have
 * their own (`createKickReactionLayer`, `createLegBlowLayer`).
 */
export const trunkKickOf = (kick: { readonly kind: KickKind; readonly leg: 'L' | 'R'; readonly region: AimRegion; readonly away: readonly [number, number]; readonly trained: boolean }): TrunkKick | null => {
  const { kind, leg, region, away, trained } = kick
  if (kind === 'sweep' || /^(thigh|shin|foot)/.test(region)) return null
  const share = trained ? TRUNK_KICK_TRAINED : 1
  if (kind === 'round') {
    // a right leg goes from the kicker's right to its left
    const across = leg === 'R' ? 1 : -1
    const on = Math.sqrt(1 - ROUND_ACROSS ** 2)
    return { how: 'thrown', share, way: [away[0] * on + away[1] * across * ROUND_ACROSS, away[1] * on - away[0] * across * ROUND_ACROSS] }
  }
  const folds = (region === 'stomach' || region === 'pelvis') && away[1] < 0
  return { how: folds ? 'folded' : 'thrown', share, way: away }
}

type StandingFoot = {
  /** Where the ankle is from its place at rest (metres, x left, z forward), how far the foot is turned (radians, positive to the left) and its heel is up on its ball (metres). */
  readonly at: readonly [number, number]
  readonly turn: number
  readonly heel: number
}
/** Where the feet of a body stand, and how far its pelvis is down over them (metres). */
export type StandingFeet = { readonly L: StandingFoot; readonly R: StandingFoot; readonly down: number; /** The foot in the air, null with both on the floor. */ readonly raised: 'L' | 'R' | null }

/** The ball of a foot this far up is in the air (metres). */
const FOOT_RAISED = 0.015
export const standingFeetOf = (skeleton: Skeleton, pose: Float64Array): StandingFeet => {
  const { index, reference: r } = skeleton
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, posed)
  const p = posed.position
  const pelvis = index.get('pelvis')! * 3
  const up = { L: 0, R: 0 }
  const footOf = (side: 'L' | 'R'): StandingFoot => {
    const [ankle, toes] = [index.get(`ankle${side}`)! * 3, index.get(`toes${side}`)! * 3]
    const yawIn = (of: ArrayLike<number>): number => Math.atan2(of[toes]! - of[ankle]!, of[toes + 2]! - of[ankle + 2]!)
    const turn = yawIn(p) - yawIn(r)
    up[side] = p[toes + 1]! - r[toes + 1]!
    return {
      at: [p[ankle]! - p[pelvis]! - r[ankle]! + r[pelvis]!, p[ankle + 2]! - p[pelvis + 2]! - r[ankle + 2]! + r[pelvis + 2]!],
      turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
      heel: up[side] > FOOT_RAISED ? 0 : Math.max(0, p[ankle + 1]! - r[ankle + 1]! - up[side]),
    }
  }
  const [L, R] = [footOf('L'), footOf('R')]
  const raised = Math.max(up.L, up.R) <= FOOT_RAISED ? null : up.L > up.R ? 'L' : 'R'
  return { L, R, down: Math.max(0, r[pelvis + 1]! - p[pelvis + 1]!), raised }
}

/** How far the pelvis is down through the step, and how high a foot goes in it: at rest, and from a stance, a longer way for a foot (metres). */
const STEP_DOWN = 0.03
const STEP_UP = { rest: 0.045, stance: 0.06 } as const
/**
 * The step a body takes with a kick to its trunk: a foot goes `length` metres `way` and the other comes to it, the first on the side it goes to. Quick (CHOSEN): the hips are on their way from the contact on.
 * `feet`: it begins with them where they are (a fighter's stance, a turn cut short by the kick) and ends with them side by side; the one in the air, or the farthest `way`, goes first. Left out, they are at rest.
 */
export const trunkKickStepOf = (way: readonly [number, number], length: number, feet: StandingFeet | null = null): Stepping => {
  const by: readonly [number, number] = [way[0] * length, way[1] * length]
  const farther = feet ? (feet.L.at[0] - feet.R.at[0]) * way[0] + (feet.L.at[1] - feet.R.at[1]) * way[1] : 0
  const first = feet?.raised ?? (Math.abs(farther) > 0.05 ? (farther > 0 ? 'L' : 'R') : way[0] > 0.3 ? 'L' : 'R')
  const moveOf = (foot: 'L' | 'R', from: number, to: number): FootMove => {
    const stood = feet?.[foot]
    return { foot, from, to, by: stood ? [by[0] - stood.at[0], by[1] - stood.at[1]] : by, turn: stood ? -stood.turn : 0, lift: stood ? STEP_UP.stance : STEP_UP.rest, ...(stood && { heel: -stood.heel }) }
  }
  const stands = feet ? (['L', 'R'] as const).map((foot): FootMove => ({ foot, from: 0, to: 0, by: feet[foot].at, turn: feet[foot].turn, lift: 0, heel: feet[foot].heel })) : []
  const down = Math.max(STEP_DOWN, feet?.down ?? 0)
  return {
    duration: 0.6,
    pelvis: { from: 0, to: 0.46, shift: by, turn: 0, held: -down, ...(down > STEP_DOWN && { rise: down - STEP_DOWN }) },
    moves: [...stands, moveOf(first, 0.03, 0.27), moveOf(first === 'L' ? 'R' : 'L', 0.29, 0.55)],
  }
}

/** Lays the reaction to a kick to the trunk over a pose. Made once per body. */
export type TrunkKickLayer = {
  /** `t` seconds after the contact, the arms by how much they are at `rest` (0 to 1: not in a guard); with `from`, only what the time from it to `t` adds. */
  lay(pose: Float64Array, kick: TrunkKick, t: number, rest: number, from?: number): void
}
export const createTrunkKickLayer = (skeleton: Skeleton): TrunkKickLayer => {
  const give = createGive(skeleton)
  const height = skeleton.measures.hipHeight
  return {
    lay(pose, { how, way, share }, t, rest, from = 0) {
      const sizes = TRUNK_KICK[how]
      const [w0, w1] = [giveWeightAt(sizes.body, RISE.body, from), giveWeightAt(sizes.body, RISE.body, t)]
      const body = share * (w1 - w0)
      const head = share * (giveWeightAt(sizes.heads, RISE.head, t) - giveWeightAt(sizes.heads, RISE.head, from))
      const arms = share * rest * giveWeightAt(sizes.armed, RISE.arms, t)
      if (body === 0 && head === 0 && arms === 0) return
      give.begin(pose)
      const lean = (shares: Shares, degrees: number): void => {
        for (const [id, part] of Object.entries(shares)) {
          give.add(pose, `${id}.flexion`, way[1] * degrees * part)
          give.add(pose, `${id}.lateralFlexion`, way[0] * degrees * part)
        }
      }
      lean(LEAN_SHARES, sizes.lean * body)
      lean(HEAD_SHARES, -sizes.head * head)
      for (const [name, degrees] of Object.entries(sizes.fold)) give.add(pose, name, degrees * body)
      if (from === 0 && arms > 0) {
        const goals = sizes.ahead === 0 ? sizes.arms : { ...sizes.arms, 'shoulder.flexion': -way[1] * sizes.ahead }
        for (const [name, degrees] of Object.entries(goals))
          for (const side of ['L', 'R'] as const) {
            const [id, axis] = name.split('.') as [string, string]
            const slot = poseSlot(skeleton, `${id}${side}`, axis)
            pose[slot] = pose[slot]! + (degrees - pose[slot]!) * arms
          }
      }
      // a straight knee bends as the root of what the hips come down: by the square, it bends evenly
      give.hips(pose, way[0] * height * sizes.along * body, way[1] * height * sizes.along * body, height * sizes.drop * share * (w1 * w1 - w0 * w0))
    },
  }
}
