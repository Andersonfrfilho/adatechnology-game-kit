import { skeleton as pure } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'

/** Somebody a blow with the butt can land on: a target of the range, one of a crowd. */
export type WhipTarget = {
  /** On the floor, or on its way there: it is under the blow. */
  readonly down: boolean
  /** As it is drawn now; null once it is gone. */
  aimBody(): pure.DrawnAimBody | null
  struck(blow: { readonly direction: Vec3; readonly energy: number; readonly region: pure.AimRegion; readonly onFace: boolean; readonly at?: Vec3 }): void
}

/**
 * Where a blow with the butt of a pistol goes (owner, 2026-12-25: by region, as the punches and the melee weapons do): when it is thrown the aim picks the body and the region of it
 * (`pure.createRegionAim`) among those the blow takes, and both are kept until it lands; the point on the region follows the body. With somebody in reach it always lands.
 */
/**
 * The blow with the butt: the regions it takes (`WHIP_REGIONS` of game-weapons, which this package does not import), how far it gets from the shoulder with the trunk behind it, how far a step in
 * takes it, and what it lacks without asking for one, metres; nearer than `room` from the shoulder to the middle of the body struck it steps back as the hand goes up, and the feet stay planted all through it. Once it has landed the body steps back until the shoulder is `clear` of the middle of who was struck, `back` at the most in `backFor`
 * seconds: who takes a blow folds toward it, and the hands and the muzzle on their way home would go through that body.
 */
export const MANNEQUIN_WHIP: { readonly regions: readonly pure.AimRegion[]; readonly reach: number; readonly step: number; readonly near: number; readonly room: number; readonly clear: number; readonly back: number; readonly backFor: number } = { regions: ['head', 'neck', 'chest', 'ribsL', 'ribsR', 'stomach', 'upperArmL', 'upperArmR'], reach: 0.62, step: 0.45, near: 0.03, room: 0.68, clear: 0.95, back: 0.35, backFor: 0.5 }
export type WhipLock = { readonly target: WhipTarget; readonly region: pure.AimRegion; /** What the arm lacks to it, metres: a step takes the body there. */ readonly short: number }
export type WhipLine = {
  /** The eye and the way it aims (`aimLookOf`), world; the working shoulder and the way the body faces (radians, its front +z). */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  readonly shoulder: ArrayLike<number>
  readonly yaw: number
  /** How far the butt goes from the shoulder, and how much farther a step takes it, metres. */
  readonly reach: number
  readonly step: number
}

/** How far to each side of the front it finds a body, degrees: the punch's. */
const OPENING = 50
const EVERY_SIDE = 180
/** The head is hit in the face when the body looks at least this much toward the hand (the cosine), else on the side of it. */
const FACE_SHOWS = 0.3

export const createWhipAim = (regions: readonly pure.AimRegion[]) => {
  const aim = pure.createRegionAim<pure.DrawnAimBody>()
  const only: pure.AimRegion[] = []
  const pick = (bodies: readonly pure.DrawnAimBody[], line: WhipLine, max: number, opening: number, taken: readonly pure.AimRegion[]): pure.AimedRegion<pure.DrawnAimBody> | null => {
    aim.reset()
    return aim.pick(bodies, { eye: line.eye, look: line.look, origin: line.shoulder, yaw: line.yaw, opening, max, regions: taken })
  }
  return {
    /** Who and where a blow thrown now goes to; null with nobody in reach. A body on the floor is under it. */
    lock(targets: readonly WhipTarget[], line: WhipLine): WhipLock | null {
      const standing: WhipTarget[] = []
      const bodies: pure.DrawnAimBody[] = []
      for (const target of targets) {
        const body = target.down ? null : target.aimBody()
        if (!body) continue
        standing.push(target)
        bodies.push(body)
      }
      const whole = line.reach + line.step
      // who the arm gets to where it stands comes before who asks for a step; the region is the one under the aim all the same, stepped to when it lies past the arm
      const near = pick(bodies, line, line.reach, OPENING, regions)
      const among = near?.inReach ? [near.body] : bodies
      const found = pick(among, line, whole, OPENING, regions)
      return found?.inReach ? { target: standing[bodies.indexOf(found.body)]!, region: found.region, short: Math.max(0, found.distance - line.reach) } : null
    },
    /** The middle of the region locked as its body stands now, on the side facing the shoulder (world), into `point`; one that is gone leaves it where it was. */
    follow({ target, region }: WhipLock, shoulder: ArrayLike<number>, point: { set(x: number, y: number, z: number): unknown }): void {
      only[0] = region
      const body = target.aimBody()
      if (!body) return
      const { point: at } = pick([body], { eye: shoulder, look: LEVEL, shoulder, yaw: 0, reach: 0, step: 0 }, Infinity, EVERY_SIDE, only)!
      point.set(at[0]!, at[1]!, at[2]!)
    },
    /** Whether the head locked is hit on its face. */
    onFace({ target }: WhipLock, from: ArrayLike<number>): boolean {
      const frame = target.aimBody()?.frame
      if (!frame) return false
      const x = from[0]! - frame.x, z = from[2]! - frame.z
      return x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw) >= FACE_SHOWS * Math.hypot(x, z)
    },
  }
}
const LEVEL = [0, 0, 1]
export type WhipAim = ReturnType<typeof createWhipAim>
