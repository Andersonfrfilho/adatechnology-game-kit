import { ELEMENT_STRIDE, centreInto, groundOf, lowestPointOf, partIndex } from './ground'
import type { KickKind } from './kicks'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { poseSlot } from './skeleton'

/**
 * Kicking a body on the floor (owner, 2026-12-21: "chutar quem está no chão (nocauteado ou caído por golpe)"): near a body down, the kick becomes a stomp (the heel driven down onto it) or a
 * low kick (the instep swung at it), by how far it lies (`groundKickKindOf`); it goes for the head or the ribs, the one under the kicker's look (`groundKickRegionOf`), at the top of that part
 * of the body as it lies (`groundKickPointsOf`: the foot meets the surface, it does not go into the body); the body takes it (`layGroundKickReaction`: it curls up over the ribs, the head turns
 * away and the hands come to it) and is pushed a little along the kick. Plain numbers and the body's own volume; angles are degrees. The numbers are CHOSEN (no capture of a kick on a body lying).
 */

export type GroundKickRegion = 'head' | 'ribs'
export const GROUND_KICK_REGIONS: readonly GroundKickRegion[] = ['head', 'ribs']

/**
 * The rules (CHOSEN): a body lying within `stompWithin` metres of the kicker's feet (along the floor, to the point kicked) is stomped, out to `reach` it is kicked low, past it not at all (the
 * low kick's instep meets the floor's height about 0.65 m ahead of the feet, the body glides `KICK_GLIDE` to it);
 * the look picks the region within `cone` degrees of it (the nearer to the look); the push along the kick (metres) and the seconds of the reaction (`rise` up, gone at `seconds`).
 */
export const GROUND_KICK = {
  stompWithin: 0.55,
  reach: 0.78,
  cone: 35,
  push: { head: 0.04, ribs: 0.08 } as Readonly<Record<GroundKickRegion, number>>,
  rise: 0.08,
  seconds: 0.9,
  /**
   * Where the low kick's instep goes on the part: its near side, off its top toward the kicker by `back` (about the half breadth of the head, of the chest) at `height` of the top's height over
   * the floor (the instep swings in level; on the top itself it went 2 cm into the head, and the ribs' top was out of a level swing's way).
   */
  lowSide: { head: { back: 0.08, height: 0.6 }, ribs: { back: 0.13, height: 0.6 } } as Readonly<Record<GroundKickRegion, { readonly back: number; readonly height: number }>>,
} as const

/**
 * The point kick `kind` goes for on `region`, whose top is `top` (`groundKickPointsOf`), the kicker's way to it along the floor `way` (unit x, z): the stomp's heel on the top, the low kick's
 * instep on the near side (`GROUND_KICK.lowSide`). Into `out`.
 */
export const groundKickAimOf = (kind: Extract<KickKind, 'low' | 'stomp'>, region: GroundKickRegion, top: ArrayLike<number>, way: readonly [number, number], out: Float64Array): Float64Array => {
  const side = kind === 'low' ? GROUND_KICK.lowSide[region] : { back: 0, height: 1 }
  out[0] = top[0]! - way[0] * side.back
  out[1] = top[1]! * side.height
  out[2] = top[2]! - way[1] * side.back
  return out
}

/** The kick at a body lying `distance` metres away along the floor: the stomp near, the low kick farther, none past the reach. */
export const groundKickKindOf = (distance: number): Extract<KickKind, 'low' | 'stomp'> | null =>
  distance <= GROUND_KICK.stompWithin ? 'stomp' : distance <= GROUND_KICK.reach ? 'low' : null

const C = new Float64Array(3)
const L = new Float64Array(3)
/**
 * The top of the head and of the ribs of a body as it lies (`posed`, its own frame), into `out` (head x, y, z, then the ribs): the highest point of the volume's head and of its trunk (the
 * chest), where a foot coming down or across meets the body. No allocation.
 */
export const groundKickPointsOf = (skeleton: Skeleton, posed: PosedSkeleton, out: Float64Array): Float64Array => {
  const volume = groundOf(skeleton).volume
  const head = partIndex('head')
  const trunk = partIndex('trunk')
  out[1] = -Infinity
  out[4] = -Infinity
  for (let e = 0; e < volume.count; e++) {
    const part = volume.elements[e * ELEMENT_STRIDE + 13]
    if (part !== head && part !== trunk) continue
    // the highest point of an element is the lowest mirrored through its centre
    centreInto(volume, posed, e, C, 0)
    lowestPointOf(volume, posed, e, L, 0)
    const o = part === head ? 0 : 3
    const y = 2 * C[1]! - L[1]!
    if (y > out[o + 1]!) {
      out[o] = 2 * C[0]! - L[0]!
      out[o + 1] = y
      out[o + 2] = 2 * C[2]! - L[2]!
    }
  }
  return out
}

/**
 * The region under the look: from `eye` along `look` (unit, the same frame as `points`, `groundKickPointsOf`), the head or the ribs the look passes nearer to (the angle), within
 * `GROUND_KICK.cone`; null when neither is.
 */
export const groundKickRegionOf = (eye: ArrayLike<number>, look: ArrayLike<number>, points: ArrayLike<number>): GroundKickRegion | null => {
  let best: GroundKickRegion | null = null
  let bestAngle: number = GROUND_KICK.cone
  for (const [i, region] of GROUND_KICK_REGIONS.entries()) {
    const dx = points[i * 3]! - eye[0]!
    const dy = points[i * 3 + 1]! - eye[1]!
    const dz = points[i * 3 + 2]! - eye[2]!
    const length = Math.hypot(dx, dy, dz) || 1
    const angle = (Math.acos(Math.max(-1, Math.min(1, (dx * look[0]! + dy * look[1]! + dz * look[2]!) / length))) * 180) / Math.PI
    if (angle <= bestAngle) {
      best = region
      bestAngle = angle
    }
  }
  return best
}

/** Where a body on the floor takes a blow it answers: a kick's two regions, and those only a punch goes to (the hips, an arm, a leg). */
export type GroundBlowRegion = GroundKickRegion | 'hips' | 'armL' | 'armR' | 'legL' | 'legR'

/**
 * How a body on the floor takes a kick, degrees laid over its lying pose at full weight (`joint.axis`, both sides for a joint of two; `twist` and `lateralFlexion` signed by the side the
 * kick came from): kicked in the ribs it curls up (hips and knees drawn in, the trunk bent over them, the arms in over the ribs); in the head the head turns away and tucks, the hands come up
 * to it.
 */
export const GROUND_KICK_REACTION: Readonly<Record<GroundKickRegion, Readonly<Record<string, number>>>> = {
  ribs: { 'hip.flexion': 28, 'knee.flexion': 35, 'lumbar.flexion': 18, 'thoracic.flexion': 14, 'neck.flexion': 12, 'shoulder.flexion': 30, 'elbow.flexion': 45, 'lumbar.lateralFlexion': 8 },
  head: { 'neck.twist': 30, 'neck.flexion': 18, 'head.twist': 12, 'shoulder.flexion': 55, 'elbow.flexion': 70, 'hip.flexion': 12, 'knee.flexion': 15 },
}

/**
 * The same of a punch to the rest of the body (CHOSEN): the hips turn away under a chest that stays, the knees drawn in a little; the arm or the leg hit is drawn in, that one alone. Face down the knee does
 * not go through the floor (the leg folds up behind) and only the forearm is drawn in: the upper arm carried off by its shoulder left the fist in the air on the very frame it landed.
 */
const LIMB_REACTION = {
  hips: { 'pelvis.twist': 16, 'lumbar.twist': -4, 'thoracic.twist': -12, 'hip.flexion': 18, 'knee.flexion': 34 },
  arm: { 'clavicle.elevation': 10, 'shoulder.flexion': 25, 'elbow.flexion': 50 },
  armProne: { 'elbow.flexion': 60 },
  leg: { 'hip.flexion': 28, 'knee.flexion': 52 },
  legProne: { 'hip.abduction': 8, 'knee.flexion': 45 },
} as const
const reactionOf = (region: GroundBlowRegion, prone: boolean): Readonly<Record<string, number>> => {
  if (region === 'head' || region === 'ribs') return GROUND_KICK_REACTION[region]
  if (region === 'hips') return LIMB_REACTION.hips
  if (region.startsWith('arm')) return prone ? LIMB_REACTION.armProne : LIMB_REACTION.arm
  return prone ? LIMB_REACTION.legProne : LIMB_REACTION.leg
}

/** Whether a body lying (`posed`) has its front to the floor. */
export const liesProne = (skeleton: Skeleton, posed: PosedSkeleton): boolean => {
  const at = (joint: string, c: number): number => posed.position[skeleton.index.get(joint)! * 3 + c]!
  // the height of its front: its left across its length
  const left = [0, 2].map((c) => at('hipL', c) - at('hipR', c)) as [number, number]
  const long = [0, 2].map((c) => at('neck', c) - at('pelvis', c)) as [number, number]
  return left[1] * long[0] - left[0] * long[1] < -0.5 * Math.hypot(...left) * Math.hypot(...long)
}

/** The weight of the reaction `t` seconds after the kick: up in `GROUND_KICK.rise`, then down to none at `GROUND_KICK.seconds` (smooth). */
export const groundKickReactionWeightOf = (t: number): number => {
  if (t <= 0 || t >= GROUND_KICK.seconds) return 0
  if (t < GROUND_KICK.rise) return t / GROUND_KICK.rise
  const u = (t - GROUND_KICK.rise) / (GROUND_KICK.seconds - GROUND_KICK.rise)
  return 1 - u * u * (3 - 2 * u)
}

/** The limbs a reaction draws in, and the share of it each is given (1 the whole of it): the head, the neck and the trunk always take theirs whole. */
export const GROUND_LIMBS = ['armL', 'armR', 'legL', 'legR'] as const
export type GroundLimb = (typeof GROUND_LIMBS)[number]
export type GroundLimbShares = Readonly<Record<GroundLimb, number>>
const LIMB_JOINT = /^(?:(clavicle|shoulder|elbow)|hip|knee)(L|R)$/

/** Adds the reaction to a blow in `region` (from the body's side `side`: +1 its left, -1 its right) at `weight` to `pose`, of a body on its face when `prone`, its limbs by their `shares`. The skeleton's ranges hold it when the pose is posed. */
export const layGroundKickReaction = (skeleton: Skeleton, pose: Float64Array, region: GroundBlowRegion, side: number, weight: number, prone = false, shares?: GroundLimbShares): void => {
  if (weight <= 0) return
  // an arm or a leg answers alone
  const only = region.startsWith('arm') || region.startsWith('leg') ? region.slice(-1) : null
  // the hips turn away from the blow by what is up: face down that is the back, and its twist is the other way about
  const away = region === 'hips' && prone ? 1 : -1
  for (const [name, value] of Object.entries(reactionOf(region, prone))) {
    const [joint, axis] = name.split('.') as [string, string]
    const signed = axis === 'twist' || axis === 'lateralFlexion' ? away * value * Math.sign(side || 1) : value
    for (const id of skeleton.index.has(joint) ? [joint] : only ? [joint + only] : [`${joint}L`, `${joint}R`]) {
      if (!skeleton.index.has(id)) continue
      const [, arm, half] = (shares && LIMB_JOINT.exec(id)) ?? []
      const share = half ? shares![`${arm ? 'arm' : 'leg'}${half as 'L' | 'R'}`] : 1
      pose[poseSlot(skeleton, id, axis)] += signed * weight * share
    }
  }
}
