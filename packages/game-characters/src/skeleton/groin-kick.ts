import type { AimBody } from './aim-region'
import { rotateBy } from './ground/contact-roll'
import type { KickKind } from './kicks'
import type { BodyMeasures } from './measures'
import type { Skeleton } from './skeleton'

/**
 * The front kick to the groin (owner, 2026-12-27: "a mulher tem opção de dar chute nas genitais do homem isso faz ele cair"): self-defence, no key of its own. A front kick whose aim passes a small
 * zone low on the front of the pelvis goes there when the rule lets this body kick that one there (`mayGroinKick`), and one that lands clean brings him down by the fall of its own cause (`groin`,
 * `falls.ts`); the rest of the pelvis is the kick it was. Plain data: a game passes a rule of its own.
 */

/** Who a side of the rule is: the sex (left out, either) and the least age, years. */
export type GroinKickBody = { readonly sex?: BodyMeasures['sex']; readonly minAge: number }
export type GroinKickRule = { readonly attacker: GroinKickBody; readonly target: GroinKickBody }

/** Nobody under this age is ever kicked there, whatever the rule says (years). */
export const GROIN_KICK_ADULT_AGE = 18
/** The kit's own rule: an adult woman, on an adult man. */
export const GROIN_KICK_RULE: GroinKickRule = { attacker: { sex: 'female', minAge: GROIN_KICK_ADULT_AGE }, target: { sex: 'male', minAge: GROIN_KICK_ADULT_AGE } }

type Who = Pick<BodyMeasures, 'sex' | 'age'>
const fits = (body: Who, side: GroinKickBody): boolean => (side.sex === undefined || body.sex === side.sex) && body.age >= side.minAge

/** Whether `attacker` may kick `target` in the groin by `rule` (null: nobody). A child or a teenager is never a target: no rule changes that. */
export const mayGroinKick = (attacker: Who, target: Who, rule: GroinKickRule | null = GROIN_KICK_RULE): boolean =>
  rule !== null && target.age >= GROIN_KICK_ADULT_AGE && fits(attacker, rule.attacker) && fits(target, rule.target)

/** The zone, chosen: `above`, its middle over the crotch, and `radius`, shares of the stature (3.5 and 5.5 cm on 1.76 m); `front`, the least cosine between the front of the pelvis and the way to who kicks (45 degrees to each side). */
export const GROIN_ZONE = { above: 0.02, radius: 0.031, front: 0.7 } as const
/** A kick is clean with the skin of the foot this near his (metres); one that only grazes him, or meets him turned away from the zone's front, folds him and he stays on his feet. */
export const GROIN_KICK_CLEAN = 0.02

const LOCAL = [0, 0, 0]
const TURNED = [0, 0, 0]

/** The middle of the zone on the front of body `body` (where the eye sees it, not inside: looking down from 0.7 m the two are 10 cm apart) as it is posed (world) into `out`, and the way its front faces (world, unit) into `front`. */
export const groinPointOf = ({ skeleton, posed, frame }: AimBody, out: Float64Array, front: Float64Array): void => {
  const pelvis = skeleton.index.get('pelvis')!
  const { stature, crotchHeight, sections } = skeleton.measures
  const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
  LOCAL[0] = 0
  LOCAL[2] = sections.torso.hips.front
  LOCAL[1] = crotchHeight + GROIN_ZONE.above * stature - skeleton.reference[pelvis * 3 + 1]!
  rotateBy(posed.orientation, pelvis * 4, LOCAL, false, TURNED)
  const x = posed.position[pelvis * 3]! + TURNED[0]!, z = posed.position[pelvis * 3 + 2]! + TURNED[2]!
  out[0] = frame.x + x * c + z * s
  out[1] = frame.y + posed.position[pelvis * 3 + 1]! + TURNED[1]!
  out[2] = frame.z - x * s + z * c
  LOCAL[1] = 0
  LOCAL[2] = 1
  rotateBy(posed.orientation, pelvis * 4, LOCAL, false, TURNED)
  front[0] = TURNED[0]! * c + TURNED[2]! * s
  front[1] = TURNED[1]!
  front[2] = -TURNED[0]! * s + TURNED[2]! * c
}

const AT = new Float64Array(3)
const FRONT = new Float64Array(3)
/** How much the point (`x`, `z`) of the floor is in front of the zone (`AT`, `FRONT`): the cosine between the two ways. */
const aheadOf = (x: number, z: number): number => {
  const dx = x - AT[0]!, dz = z - AT[2]!
  return (dx * FRONT[0]! + dz * FRONT[2]!) / (Math.hypot(dx, dz) * Math.hypot(FRONT[0]!, FRONT[2]!) || 1)
}

/** Whether a kick of `kind` thrown from (`from`: x, z of the floor, world) with the aim along `look` from `eye` (world) goes for the zone: the front kick alone, from in front, the line of the aim within its radius. */
export const aimsAtGroin = (kind: KickKind, body: AimBody, eye: ArrayLike<number>, look: ArrayLike<number>, from: readonly [number, number]): boolean => {
  if (kind !== 'front') return false
  groinPointOf(body, AT, FRONT)
  if (aheadOf(from[0], from[1]) < GROIN_ZONE.front) return false
  const [x, y, z] = [AT[0]! - eye[0]!, AT[1]! - eye[1]!, AT[2]! - eye[2]!]
  const length = Math.hypot(look[0]!, look[1]!, look[2]!) || 1
  const along = (x * look[0]! + y * look[1]! + z * look[2]!) / length
  return along > 0 && Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)) <= GROIN_ZONE.radius * body.skeleton.measures.stature
}

/** What a kick that reached the zone does: `falls`, clean and from in front as it landed; `folds`, a graze or a body that turned away meanwhile. `gap`: from the skin of the foot to his, metres; `from`: where who kicks stands. */
export const groinKickOutcomeOf = (body: AimBody, gap: number, from: readonly [number, number]): 'falls' | 'folds' => {
  groinPointOf(body, AT, FRONT)
  return gap <= GROIN_KICK_CLEAN && aheadOf(from[0], from[1]) >= GROIN_ZONE.front ? 'falls' : 'folds'
}

/** Where the hand of a body folded by a kick there goes: the palm on the lower belly over the zone. */
export const groinHurtPlaceOf = (skeleton: Skeleton): { readonly joint: string; readonly at: readonly [number, number, number]; readonly side: 'L' | 'R' } => {
  const { sections } = skeleton.measures
  return { joint: 'pelvis', at: [0, 0, sections.torso.hips.front + sections.hand.thickness / 2], side: 'R' }
}
