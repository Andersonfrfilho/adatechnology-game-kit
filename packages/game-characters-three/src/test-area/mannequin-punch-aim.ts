import { skeleton as pure } from '@adatechnology/game-characters'
import type { FightZone } from '@adatechnology/game-player'

import { isLow } from './mannequin-hit-rising'

/**
 * Where the player's punches go (owner, 2026-12-22: "é por região mesmo"; with somebody in reach a blow always lands): when a punch is thrown, the aim picks the body and the region of it
 * (`pure.createRegionAim`) among those the punch takes (`pure.punchRegionsOf`), and both are kept until the punch ends; the point on the region follows the body.
 */

/** A body as the aim needs it: its object is kept from frame to frame, `place` is where it stands now. */
type Standing = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number }; readonly npc?: { readonly down: { readonly phase: string } | null } | null }
type Frame = { x: number; y: number; z: number; yaw: number }

/** How far to each side of the player's front a punch finds a body, degrees; at the contact the point may have gone `PUNCH_DRIFT` further. */
export const PUNCH_OPENING = 50
export const PUNCH_DRIFT = 25
/**
 * How much farther off the player's front than who the line found somebody at hand may be and still come first (degrees, to the middle of each body). Measured: the child beside the camera of the third
 * person is 34 farther than the tall man behind it, and takes the blow; a body 39 farther than one nearly under the aim does not.
 */
const AT_HAND_MARGIN = 36
/** A body whose face looks at least this much toward the fist (the cosine) is hit on the face, else on the side of the head it shows. */
const FACE_SHOWS = 0.3
const EVERY_SIDE = 180
/** How far out from its middle the arm across from the fist is hit, a share of its half thickness: there the thumb is on the trunk's side, and it met the trunk first and held the fist off the arm. */
const ARM_OUTWARD = 0.3
/** CHOSEN: how much less far from the head of a body on the floor or getting up the knuckles stop, metres: seen from over it, the head drawn is a centimetre and more inside the surface it is aimed on. */
const HEAD_PRESS = 0.02
/** The arm surely gets to what is this much inside its reach (metres): the knuckles stop on the skin, not in it, and the body breathes and sways until the contact. */
const REACH_SPARE = 0.02
/** What going down adds to the arm's way along the floor to a body lying, metres: the trunk leans over the feet. What no stoop gets to is let go as the punch is locked (`PunchLock.lying`). */
const STOOP_REACH = 0.3
/** Nearer than this along the floor a region of a body lying is under the fist whichever way the player faces, metres. */
const UNDER_ARM = 0.25
/** A body on the floor (falling, lying or still low as it gets up: `isLow`) is punched where it lies bare (`pure.createGroundPunchAim`), whatever punch is thrown. */
const isDown = (body: Standing): boolean => isLow(body)

/** The vitals' zone of a punch to `region`: the chest counts as the ribs (the same cage), a shoulder or an upper arm as a limb (the thigh's numbers). */
export const punchZoneOf = (region: pure.AimRegion): FightZone => {
  const answer = pure.punchAnswerOf(region)
  if (answer === 'leg' || region.startsWith('upperArm')) return 'thigh'
  return answer === 'head' || answer === 'stomach' ? answer : 'ribs'
}

export type PunchLock<B extends Standing> = {
  readonly body: B
  readonly region: pure.AimRegion
  readonly answer: pure.PunchAnswer
  readonly zone: FightZone
  /** Whether the arm gets to it from where the body stands (false: it is thrown at a body a little too far, which may come nearer). */
  readonly inReach: boolean
  /** The region under the aim when it asks the body to stoop (`pure.PUNCH_STOOP_REGIONS`), else null: `region` is this one once the body can go down for it (`stoopedLockOf`). */
  readonly stoopFor: pure.AimRegion | null
  /** The region marked at the press, and whether the line met it: what the screen goes on showing until the punch ends. */
  readonly marked: pure.AimRegion
  readonly direct: boolean
  /** Of a body on the floor, the regions a fist finds bare, the nearest to the aim first: the punch goes down to the first of them the body gets to. Null for one on its feet. */
  readonly lying: readonly pure.AimRegion[] | null
  /** Where the player goes to strike `region` of a body on the floor that is itself in the way of the straight step (`groundStandOf`), world; left out, it steps straight to it. */
  readonly stand?: readonly [number, number]
  /** `stand` was chosen for the player's own legs (`createGroundBeside`): whether they are out of the body lying there. */
  readonly beside?: boolean
  /** Of a body getting up: when the fist is there (seconds of the room's clock), which its point is read for until then. */
  readonly meets?: number
  readonly aimed: pure.AimBody
  /** The way the player's body faces at the contact (radians, the body's yaw). */
  readonly front: number
}

/** The same punch with the body going down for it: at the region under the aim itself; on a body on the floor, at the bare one it gets to, which the screen then marks (never a mark the fist does not go to). */
export const stoopedLockOf = <B extends Standing>(lock: PunchLock<B>, region: pure.AimRegion): PunchLock<B> => ({ ...lock, region, answer: pure.punchAnswerOf(region), zone: punchZoneOf(region), inReach: true, marked: lock.lying ? region : lock.marked })

/** What the aim is on: the body and the region of it under the line, and where the line meets it (`direct`) or comes nearest. The mark on the screen shows it and a punch goes to it: one choice, made once. */
export type AimMark<B extends Standing> = { readonly body: B; readonly region: pure.AimRegion; readonly direct: boolean; readonly point: readonly [number, number, number] }
export type MarkLine<B extends Standing> = {
  readonly bodies: readonly B[]
  /** The eye and the way it aims (`aimLookOf`), world. */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** The middle of the two fists' shoulders, the way the player faces and how far the knuckles go: whichever hand strikes, the choice is the same. */
  readonly origin: ArrayLike<number>
  readonly yaw: number
  readonly arm: number
  /** How much of `arm` is the step in (metres): who is at hand without it comes before one it is taken to, unless the line is on that one. */
  readonly step: number
  /** How much farther than the arm a body is still aimed at (metres). */
  readonly extra: number
}

export type PunchThrow<B extends Standing> = {
  readonly strike: string
  readonly mark: AimMark<B>
  /** The eye and the way it aims (`aimLookOf`), world. */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** The fist's shoulder at the contact (world), the player's front (radians, the body's) and how far the knuckles go from the shoulder. */
  readonly shoulder: ArrayLike<number>
  readonly yaw: number
  readonly arm: number
  /** How much farther than the arm a body is still thrown at (metres): it or the player may come nearer before the contact. */
  readonly extra: number
  /** The side of a body turned to `yaw` that faces the fist (+1 its left), and whether its head is within the fist's height. */
  readonly sideOf: (yaw: number) => number
  readonly headInReach: (body: B) => boolean
  /** The regions a blow that is no punch takes (the shove), in place of `pure.punchRegionsOf`; it goes down for nobody standing. */
  readonly regions?: readonly pure.AimRegion[] | undefined
}

export type PunchAim<B extends Standing> = {
  /** What the aim is on now; null with nobody in reach. */
  mark(line: MarkLine<B>): AimMark<B> | null
  /** The mark made at the press, on its region as the body is now: the side of it that shows to `from` (world). */
  markOn(mark: AimMark<B>, from: ArrayLike<number>): AimMark<B>
  /** The region a punch thrown now goes to on the body marked: the one marked, and only when this punch does not take it (`pure.PUNCH_PLACES`) or its arm does not get there, the nearest it does; null for a blow that is not a punch. */
  lock(thrown: PunchThrow<B>): PunchLock<B> | null
  /**
   * The point of the region locked as its body stands now, on the side facing `shoulder` (world), `skin` metres out of its surface, into `out`. `hand`: the fist that goes there; an arm across from it is
   * hit on its outer part (`ARM_OUTWARD`). `posed`: the body as it will be, when that is not how it stands now.
   */
  follow(lock: PunchLock<B>, shoulder: ArrayLike<number>, skin: number, out: Float64Array, hand?: 'L' | 'R', posed?: pure.PosedSkeleton): void
  /** Whether a fist from `shoulder` (world) finds the region locked, of a body on the floor, bare (`pure.createGroundPunchAim`). */
  bare(lock: PunchLock<B>, shoulder: ArrayLike<number>, posed?: pure.PosedSkeleton): boolean
  /** The regions of the body of `lock`, on the floor, that a punch along the aim (`eye`, `look`) from `shoulder` finds bare within `reach`, the nearest to the aim first. */
  bareOf(lock: PunchLock<B>, line: { readonly eye: ArrayLike<number>; readonly look: ArrayLike<number>; readonly shoulder: ArrayLike<number>; readonly reach: number }, posed?: pure.PosedSkeleton): readonly pure.AimRegion[]
  /** Where a punch to the trunk stops on the body's low guard: the forearm across from the fist of `hand`, at the height of the region (`pure.lowBlockPointOf`). */
  onLowGuard(lock: PunchLock<B>, hand: 'L' | 'R', shoulder: ArrayLike<number>, skin: number, out: Float64Array): void
  /** Whether the blow lands on the face (`strikeLandingOf`) and not on the back or the side of the head: the region is the head and the body looks toward `shoulder`. */
  onFace(lock: PunchLock<B>, shoulder: ArrayLike<number>): boolean
}

/** The crosshair's point is this far ahead of the eye at least (metres): nearer (the ray stopped on something beside or behind the player) it says nothing, and the look does. */
const AHEAD = 0.2
/**
 * The way the player aims from its eye, into `out` (world, any length): the look; in the third person the way to `target`, the point the crosshair is on (`ModuleHost.aimTarget`), as the room's shots go, brought
 * sideways to the player's own front. The camera stands 0.9 m to the side: from the eye straight to that point the line would pass beside whoever is within a fist's reach. The crosshair says how high, the way
 * the player faces to which side.
 */
export const aimLookOf = (eye: ArrayLike<number>, look: ArrayLike<number>, target: ArrayLike<number> | null, out: Float64Array): void => {
  for (let c = 0; c < 3; c++) out[c] = look[c]!
  if (!target) return
  const flat = Math.hypot(look[0]!, look[2]!) || 1
  const fx = look[0]! / flat, fz = look[2]! / flat
  const ahead = (target[0]! - eye[0]!) * fx + (target[2]! - eye[2]!) * fz
  if (ahead < AHEAD) return
  out[0] = fx * ahead
  out[1] = target[1]! - eye[1]!
  out[2] = fz * ahead
}

/** So many of the last looks at bodies lying are kept: a press asks for the mark and for the fist's own twice over. */
const LOOKS = 4
/** `pure.createGroundPunchAim` that answers again what it was just asked, the body and the line the same number by number. */
const createLyingAim = (): ReturnType<typeof pure.createGroundPunchAim> => {
  const aim = pure.createGroundPunchAim()
  const looks: { readonly skeleton: pure.Skeleton; readonly asked: Float64Array; readonly found: pure.GroundPunchRegions }[] = []
  let next = 0
  return (body, line) => {
    if (line.of) return aim(body, line)
    const { skeleton, posed, frame } = body
    const { eye, look, from, reach, low } = line
    const near = [eye, look, from].flatMap((at) => [at[0]!, at[1]!, at[2]!]).concat(reach, low ? 1 : 0, frame.x, frame.y, frame.z, frame.yaw)
    const { position, orientation } = posed
    const known = looks.find(({ skeleton: theirs, asked }) => theirs === skeleton && near.every((n, k) => asked[k] === n)
      && position.every((n, k) => asked[near.length + k] === n) && orientation.every((n, k) => asked[near.length + position.length + k] === n))
    if (known) return known.found
    const size = near.length + position.length + orientation.length
    // (the numbers of the oldest are written over: this is asked every frame)
    const oldest = looks[next]?.asked
    const asked = oldest?.length === size ? oldest : new Float64Array(size)
    asked.set(near)
    asked.set(position, near.length)
    asked.set(orientation, near.length + position.length)
    const found = aim(body, line)
    looks[next] = { skeleton, asked, found }
    next = (next + 1) % LOOKS
    return found
  }
}

/** What the aim may be at: a forearm or a hand hanging by the hips is no target of a punch, nor is a foot (it goes for the shin above it). */
const AIMED = pure.AIM_REGIONS.filter((region) => !region.startsWith('forearm') && !region.startsWith('hand') && !region.startsWith('foot'))

export const createPunchAim = <B extends Standing>(): PunchAim<B> => {
  const aim = pure.createRegionAim()
  const follower = pure.createRegionAim()
  const lyingAim = createLyingAim()
  const only: pure.AimBody[] = []
  const regionOnly: pure.AimRegion[] = []
  const LOOK = [0, 0, 1]
  const DOWN = [0, -1, 0]
  const LOCAL = new Float64Array(6)
  const near: pure.AimBody[] = []

  const frameNow = (lock: PunchLock<B>): Frame => {
    const frame = lock.aimed.frame as Frame
    const { x, z, yaw } = lock.body.place
    frame.x = x
    frame.z = z
    frame.yaw = yaw
    return frame
  }
  const contactOf = (lock: PunchLock<B>, shoulder: ArrayLike<number>, posed = lock.body.posed): pure.AimedRegion => {
    frameNow(lock)
    const aimed = lock.aimed as { posed: pure.PosedSkeleton } & pure.AimBody
    aimed.posed = posed
    only[0] = aimed
    regionOnly[0] = lock.region
    // every distance and every side: the region is there whatever the body did since
    return follower.pick(only, { eye: shoulder, look: LOOK, origin: shoulder, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: regionOnly })!
  }

  const aimBodyOf = (body: B, posed = body.posed): pure.AimBody => ({ skeleton: body.skeleton, posed, frame: { x: body.place.x, y: 0, z: body.place.z, yaw: body.place.yaw } })
  /** One look along `line`, nothing kept from the last (what is marked and what is struck are the same whoever asks); `reached`: null too when it finds nothing within the reach. */
  const pick = (bodies: readonly pure.AimBody[], line: pure.AimLine, reached = false): { readonly body: pure.AimBody; readonly region: pure.AimRegion; readonly inReach: boolean; readonly direct: boolean; readonly point: readonly [number, number, number] } | null => {
    aim.reset()
    const found = aim.pick(bodies, line)
    if (!found || (reached && !found.inReach)) return null
    return { body: found.body, region: found.region, inReach: found.inReach, direct: found.direct, point: [found.point[0]!, found.point[1]!, found.point[2]!] }
  }

  const markLying = ({ bodies, eye, look, origin, yaw, arm, extra }: MarkLine<B>): AimMark<B> | null => {
    let best: AimMark<B> | null = null
    let nearest = Infinity
    for (const body of bodies) {
      if (!isDown(body)) continue
      const aimed = aimBodyOf(body)
      const { regions, direct } = lyingAim(aimed, { eye, look, from: origin, reach: arm + extra + STOOP_REACH })
      const region = regions[0]
      if (!region) continue
      const { point } = pick([aimed], { eye, look, origin, yaw, opening: EVERY_SIDE, max: Infinity, regions: [region] })!
      const dx = point[0] - origin[0]!, dz = point[2] - origin[2]!
      const flat = Math.hypot(dx, dz)
      if (flat > UNDER_ARM && dx * Math.sin(yaw) + dz * Math.cos(yaw) < flat * Math.cos((PUNCH_OPENING * Math.PI) / 180)) continue
      if (best && (best.direct !== direct ? best.direct : nearest <= flat)) continue
      nearest = flat
      best = { body, region, direct, point }
    }
    return best
  }
  /** How far off the way the player faces the middle of a body is, degrees. */
  const offFront = ({ frame }: pure.AimBody, origin: ArrayLike<number>, yaw: number): number => {
    const turn = Math.atan2(frame.x - origin[0]!, frame.z - origin[2]!) - yaw
    return (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * 180) / Math.PI
  }
  const markStanding = ({ bodies, eye, look, origin, yaw, arm, step, extra }: MarkLine<B>): AimMark<B> | null => {
    const seen = bodies.map((body) => aimBodyOf(body))
    // who is within the arm first: with a body there the punch lands on it. In reach by a region a punch may be aimed at: a hand held up in guard puts nobody there
    const line: pure.AimLine = { eye, look, origin, yaw, opening: PUNCH_OPENING, max: arm - REACH_SPARE, regions: AIMED }
    let who = pick(seen, line, true)
    // nobody on the line and who was found asks for the step: who is at hand, not much farther off the line, comes first
    if (who && !who.direct && step > 0) {
      const most = offFront(who.body, origin, yaw) + AT_HAND_MARGIN
      near.length = 0
      for (const body of seen) {
        const { skeleton, frame } = body
        // over the floor: a small body right there asks for no step, however far down it is
        const short = Math.hypot(frame.x - origin[0]!, frame.z - origin[2]!) - skeleton.measures.sections.torso.chest.front
        if (short <= arm - step - REACH_SPARE && offFront(body, origin, yaw) <= most) near.push(body)
      }
      who = pick(near, line, true) ?? who
    }
    who ??= pick(seen, { ...line, max: arm - REACH_SPARE + extra }, true)
    if (!who) return null
    const { region, direct, point } = pick([who.body], { eye, look, origin, yaw, opening: EVERY_SIDE, max: Infinity, regions: AIMED })!
    return { body: bodies[seen.indexOf(who.body)]!, region, direct, point }
  }

  return {
    mark(line) {
      const lying = markLying(line)
      const standing = markStanding(line.bodies.some(isDown) ? { ...line, bodies: line.bodies.filter((body) => !isDown(body)) } : line)
      // who stands takes the punch, unless the aim is on who lies, or who is down is in front of who stands: on one knee, or with a look that passes near no more of who stands than a leg
      const flat = ({ point }: AimMark<B>): number => Math.hypot(point[0] - line.origin[0]!, point[2] - line.origin[2]!)
      if (standing && lying && (pure.isRaised(lying.body) || (!standing.direct && pure.punchAnswerOf(standing.region) === 'leg')) && flat(lying) < flat(standing)) return lying
      return standing && (standing.direct || !lying?.direct) ? standing : lying
    },
    markOn(mark, from) {
      const { point } = pick([aimBodyOf(mark.body)], { eye: from, look: LOOK, origin: from, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: [mark.region] })!
      return { ...mark, point }
    },
    lock(thrown) {
      const { strike, mark, eye, look, shoulder, yaw, extra } = thrown
      const { body } = mark
      const arm = thrown.arm - REACH_SPARE
      const regionsOf = (side: number): readonly pure.AimRegion[] | null => thrown.regions ?? pure.punchRegionsOf(strike, side)
      if (isDown(body) && regionsOf(1)) {
        const aimed = aimBodyOf(body)
        const { region } = mark
        // the one marked first: this fist may come at it from its other side
        const lying = [region, ...lyingAim(aimed, { eye, look, from: shoulder, reach: thrown.arm + extra + STOOP_REACH }).regions.filter((other) => other !== region)]
        return { body, region, answer: pure.punchAnswerOf(region), zone: punchZoneOf(region), inReach: false, stoopFor: region, marked: region, direct: mark.direct, lying, aimed, front: yaw }
      }
      const either = regionsOf(1)
      if (!either) return null
      const both = [...new Set([...either, ...regionsOf(-1)!])]
      const aimed = aimBodyOf(body)
      const allowed = (regions: readonly pure.AimRegion[]): readonly pure.AimRegion[] => (thrown.headInReach(body) ? regions : regions.filter((region) => pure.punchAnswerOf(region) !== 'head'))
      const natural = allowed(regionsOf(thrown.sideOf(body.place.yaw))!)
      const marked = (regions: readonly pure.AimRegion[]): readonly pure.AimRegion[] => regions.filter((region) => region === mark.region)
      // the region marked; else the regions of the punch on the side it comes from; the far side only when the arm gets to nothing else. The body is in front: any part of it is, up to where the contact is still taken
      let region: pure.AimRegion | null = null
      let inReach = false
      for (const [regions, max] of [[marked(allowed(both)), arm], [natural, arm], [allowed(both), arm], [marked(allowed(both)), arm + extra], [natural, arm + extra], [both, Infinity]] as const) {
        const found = pick([aimed], { eye, look, origin: shoulder, yaw, opening: max === Infinity ? EVERY_SIDE : PUNCH_OPENING + PUNCH_DRIFT / 3, max, regions })
        if (!found) continue
        region ??= found.region
        if (found.inReach) {
          region = found.region
          // found only past the arm: thrown at it all the same, not promised
          inReach = max === arm
          break
        }
      }
      if (!region) return null
      return { body, region, answer: pure.punchAnswerOf(region), zone: punchZoneOf(region), inReach, stoopFor: !thrown.regions && pure.PUNCH_STOOP_REGIONS.includes(mark.region) ? mark.region : null, marked: mark.region, direct: mark.direct, lying: null, aimed, front: yaw }
    },
    follow(lock, shoulder, skin, out, hand, posed) {
      const { point, normal } = contactOf(lock, shoulder, posed)
      const from = (lock.lying !== null || lock.meets !== undefined) && lock.region === 'head' ? skin - HEAD_PRESS : skin
      for (let c = 0; c < 3; c++) out[c] = point[c]! + normal[c]! * from
      if (!hand || lock.region !== (hand === 'L' ? 'upperArmR' : 'upperArmL')) return
      const { breadth, depth } = lock.body.skeleton.measures.sections.upperArm.mid
      const outward = (hand === 'R' ? 1 : -1) * ARM_OUTWARD * (Math.min(breadth, depth) / 2)
      const { yaw } = lock.body.place
      const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw)
      // along the skin only: a blow from the side would else be aimed out of it, or into it
      const off = sideX * normal[0]! + sideZ * normal[2]!
      out[0] = out[0]! + outward * (sideX - off * normal[0]!)
      out[1] = out[1]! - outward * off * normal[1]!
      out[2] = out[2]! + outward * (sideZ - off * normal[2]!)
    },
    bare(lock, shoulder, posed) {
      return lyingAim(aimBodyOf(lock.body, posed), { eye: shoulder, look: DOWN, from: shoulder, reach: Infinity, of: [lock.region] }).regions.length > 0
    },
    bareOf: (lock, { eye, look, shoulder, reach }, posed) => lyingAim(aimBodyOf(lock.body, posed), { eye, look, from: shoulder, reach: reach + STOOP_REACH }).regions,
    onLowGuard(lock, hand, shoulder, skin, out) {
      const height = contactOf(lock, shoulder).point[1]!
      const { x, z, yaw } = frameNow(lock)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const dx = shoulder[0]! - x, dz = shoulder[2]! - z
      pure.lowBlockPointOf(lock.body.skeleton, lock.body.posed, hand === 'R' ? 'L' : 'R', height, dx * c - dz * s, shoulder[1]!, dx * s + dz * c, skin, LOCAL)
      out[0] = x + LOCAL[0]! * c + LOCAL[2]! * s
      out[1] = LOCAL[1]!
      out[2] = z - LOCAL[0]! * s + LOCAL[2]! * c
    },
    onFace(lock, shoulder) {
      if (lock.region !== 'head') return false
      const { x, z, yaw } = lock.body.place
      const dx = shoulder[0]! - x, dz = shoulder[2]! - z
      return dx * Math.sin(yaw) + dz * Math.cos(yaw) >= FACE_SHOWS * Math.hypot(dx, dz)
    },
  }
}
