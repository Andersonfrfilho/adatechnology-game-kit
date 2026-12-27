import { AIM_REGIONS, createRegionAim } from './aim-region'
import type { AimBody, AimRegion } from './aim-region'
import { bodyShellOf } from './interaction/shell'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Punching a body on the floor (owner, 2026-12-23: with the opponent down the punch always went to the groin): the regions of a body as it lies that a fist coming down on it finds bare, the nearest to the aim
 * first. A region the body lies on, or one under another part of it (an arm over the chest, a leg over the other), is left out: the next one takes the punch. A trunk face down shows its back: the chest is
 * then the upper back and the stomach the loin, as in `createRegionAim`.
 */

/** The regions a punch goes to on a body lying: all but the forearms and the hands, which are what covers the others, and the feet. */
export const GROUND_PUNCH_REGIONS: readonly AimRegion[] = AIM_REGIONS.filter((region) => !region.startsWith('forearm') && !region.startsWith('hand') && !region.startsWith('foot'))

/**
 * CHOSEN: how thick the fist is on its way down (the radius of a closed hand, metres) and over how much of the way another part may stop it; how far ahead of the eye a look that passes over the body is taken
 * to the floor (nobody has to look down: what lies right in front of the feet is punched), and the height of a body lying there; the share of its standing height the thorax of a
 * body getting up is over to be before the eyes (on one knee, seated on its heels), not on the floor (`isRaised`): the look goes at it as it is.
 */
export const GROUND_PUNCH = { fist: 0.035, way: 0.3, ahead: 0.5, height: 0.15, raised: 0.48 } as const
const WAY_STEPS = 6

/** Whether the trunk of a body getting up is already up off the floor, the hips still low (`GROUND_PUNCH.raised`). */
export const isRaised = ({ skeleton, posed }: Pick<AimBody, 'skeleton' | 'posed'>): boolean => {
  const y = skeleton.index.get('thoracic')! * 3 + 1
  return posed.position[y]! > GROUND_PUNCH.raised * skeleton.reference[y]!
}

export type GroundPunchLine = {
  /** The eye and the way it aims (any length), world. */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** The shoulder the fist comes from, world. */
  readonly from: ArrayLike<number>
  /** How far from that shoulder along the floor the fist gets, stoop and step included, metres. */
  readonly reach: number
  /** A kick: its look is brought down to the floor even with the trunk of the body raised (`isRaised`), what the foot gets to comes first. */
  readonly low?: boolean
  /** The only regions asked about (every one when left out). */
  readonly of?: readonly AimRegion[]
}
/** The bare regions of a body lying, the nearest to the aim first; `direct`: the aim is on the first one itself. */
export type GroundPunchRegions = { readonly regions: readonly AimRegion[]; readonly direct: boolean }

/** Metres from (x, y, z) to the skin of the nearest forearm or hand of the body (its own frame). */
const armGap = (skeleton: Skeleton, posed: PosedSkeleton, x: number, y: number, z: number): number => {
  const { capsules } = bodyShellOf(skeleton)
  const p = posed.position
  let gap = Infinity
  // the two upper arms come first in the shell
  for (let o = 8; o < capsules.length; o += 4) {
    const a = capsules[o]! * 3, b = capsules[o + 1]! * 3
    const ax = p[a]!, ay = p[a + 1]!, az = p[a + 2]!
    const bx = p[b]! - ax, by = p[b + 1]! - ay, bz = p[b + 2]! - az
    const u = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz)))
    gap = Math.min(gap, Math.hypot(x - ax - u * bx, y - ay - u * by, z - az - u * bz) - (capsules[o + 2]! + (capsules[o + 3]! - capsules[o + 2]!) * u))
  }
  return gap
}

/** The look of `line`, or, when it passes over what lies within the reach, the same look brought down to the floor in front of the feet. */
const lookOf = ({ eye, look, reach }: GroundPunchLine): readonly [number, number, number] => {
  const flat = Math.hypot(look[0]!, look[2]!)
  const down = eye[1]! - GROUND_PUNCH.height
  if (look[1]! < 0 && (flat * down) / -look[1]! <= reach) return [look[0]!, look[1]!, look[2]!]
  const share = GROUND_PUNCH.ahead / (flat || 1)
  return [look[0]! * share, -down, look[2]! * share]
}

/** The bare regions of a body lying under an aim. Made once per player. */
export const createGroundPunchAim = (): ((body: AimBody, line: GroundPunchLine) => GroundPunchRegions) => {
  const aim = createRegionAim()
  const only: AimBody[] = []
  const pick = (eye: ArrayLike<number>, look: ArrayLike<number>, origin: ArrayLike<number>, regions: readonly AimRegion[]) => {
    aim.reset()
    // any distance, any side: the reach is counted along the floor
    return aim.pick(only, { eye, look, origin, yaw: 0, opening: 180, max: Infinity, regions })
  }
  /** Whether the fist coming from `from` finds `region` bare and within `reach`. */
  const bare = (body: AimBody, region: AimRegion, from: ArrayLike<number>, reach: number): boolean => {
    const found = pick(from, [0, -1, 0], from, [region])
    if (!found) return false
    const [x, y, z] = [found.point[0]!, found.point[1]!, found.point[2]!]
    if (Math.hypot(x - from[0]!, z - from[2]!) > reach) return false
    const wx = from[0]! - x, wy = from[1]! - y, wz = from[2]! - z
    const far = Math.hypot(wx, wy, wz)
    const c = Math.cos(body.frame.yaw), s = Math.sin(body.frame.yaw)
    for (let k = 0; k <= WAY_STEPS; k++) {
      const go = (GROUND_PUNCH.fist + (GROUND_PUNCH.way * k) / WAY_STEPS) / far
      const dx = x + wx * go - body.frame.x, dz = z + wz * go - body.frame.z
      if (armGap(body.skeleton, body.posed, dx * c - dz * s, y + wy * go - body.frame.y, dx * s + dz * c) < GROUND_PUNCH.fist) return false
    }
    // the first of the body the fist's way meets is the region itself
    return pick(from, [-wx, -wy, -wz], from, GROUND_PUNCH_REGIONS)?.region === region
  }
  return (body, line) => {
    only[0] = body
    const left = (line.of ?? GROUND_PUNCH_REGIONS).filter((region) => bare(body, region, line.from, line.reach))
    const look = isRaised(body) && !line.low ? line.look : lookOf(line)
    const regions: AimRegion[] = []
    let direct = false
    while (left.length > 0) {
      const found = pick(line.eye, look, line.from, left)
      if (!found) break
      if (regions.length === 0) direct = found.direct
      regions.push(found.region)
      left.splice(left.indexOf(found.region), 1)
    }
    return { regions, direct }
  }
}
