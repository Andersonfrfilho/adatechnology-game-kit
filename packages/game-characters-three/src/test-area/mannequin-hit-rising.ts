import { skeleton as pure } from '@adatechnology/game-characters'

import { fallReadinessOf, fallRequestFor } from './mannequin-fall-rise'
import type { DownState, sampleDownOf } from './mannequin-fall-rise'
import { groundKickTopsOf, layGroundKicked } from './mannequin-ground-kick'
import type { GroundKicked, LyingBody } from './mannequin-ground-kick'
import { kickStepSecondsOf } from '../avatar/mannequin-stride'

/**
 * Blows on a body that gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): under `pure.FALL_AGAIN.stands` of its hips' standing height it is hit as a body on the floor and
 * goes back down (`fellAgainOf`); over it, it is on its feet where it is drawn (`stoodOf`) and answers as any body standing.
 */

type Place = { readonly x: number; readonly z: number; readonly yaw: number }
/** A body of the room as its rise is read. */
type Rising = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly npc?: { readonly down: { readonly phase: string; readonly again?: unknown } | null } | null }

export const isRising = (body: Rising): boolean => body.npc?.down?.phase === 'rise'
/** On its way: getting up, or going back down out of it. By the contact of a blow thrown now it is not where it is. */
export const isMoving = (body: Rising): boolean => isRising(body) || (body.npc?.down?.phase === 'fall' && !!body.npc.down.again)
/** Getting up with its hips up: it counts as standing. */
export const isNearlyUp = (body: Rising): boolean => isRising(body) && pure.hipsShareOf(body.skeleton, body.posed) >= pure.FALL_AGAIN.stands
/** CHOSEN: hips lower than this share of their standing height are of a body whose legs are still bent. */
const UPRIGHT = 0.97
/** On its feet by a blow that found it nearly up, its legs still bent. */
export const stillBent = (body: Pick<Rising, 'skeleton' | 'posed'>): boolean => pure.hipsShareOf(body.skeleton, body.posed) < UPRIGHT
/** On the floor as a blow finds it: falling, lying, or getting up with its hips still low. */
export const isLow = (body: Rising): boolean => !!body.npc?.down && !isNearlyUp(body)

/** CHOSEN: the most a body lies on for the blows on their way at it, seconds in all: past it, it gets up whatever comes. */
export const LIE_HELD = 1
/** The seconds a body down goes on by in a frame of `dt` with a blow on its way at it: lying, it does not begin to get up before the blow is there (the floor it was aimed at would be 35 to 77 degrees away by then). */
export const lyingFor = (down: DownState, dt: number): number => {
  // (waiting for its rise it lies on anyway: none of what it may be held for goes)
  if (down.waits !== undefined) return dt
  const left = down.plan.lie - down.t
  const held = (down.held ?? 0) + dt
  if (down.phase !== 'lie' || dt < left || held > LIE_HELD) return dt
  down.held = held
  return Math.max(0, left - 1e-6)
}
/** The seconds a body lying goes on lying for the blows on their way at it (`lyingFor`). */
export const lyingLeftOf = (down: DownState): number => Math.max(0, down.plan.lie - down.t) + LIE_HELD - (down.held ?? 0)

const TOPS = new Float64Array(6)
/** The bones of the trunk, the head and the legs, joint by joint in twos. */
const PARTS = ['pelvis', 'thoracic', 'thoracic', 'head', 'hipL', 'kneeL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'kneeR', 'ankleR'] as const
/** CHOSEN: a body getting up is stomped or kicked low while the tops of its head and its ribs are under this, metres; higher, the kick asked for goes at it. */
const STOMPED_UNDER = 0.4
/** A body on the floor, getting up too, as a kick already on its way at it finds it (`LyingBody`); null on its feet. */
export const downedOf = (body: Rising & { readonly place: Place }): LyingBody | null =>
  body.npc?.down ? { skeleton: body.skeleton, posed: body.posed, x: body.place.x, z: body.place.z, yaw: body.place.yaw } : null
/** The same for a kick about to be thrown: getting up, only while it is still flat. */
export const stompedOf = (body: Rising & { readonly place: Place }): LyingBody | null => {
  const lying = downedOf(body)
  return lying && isRising(body) && Math.max(groundKickTopsOf(lying, TOPS)[1]!, TOPS[4]!) >= STOMPED_UNDER ? null : lying
}

type Spot = { x: number; z: number }
/** The point (`x`, `z`) of the frame of a body at `place`, in the world, into `out`. */
export const spotOf = (place: Place, x: number, z: number, out: Spot = { x: 0, z: 0 }): Spot => {
  const c = Math.cos(place.yaw), s = Math.sin(place.yaw)
  out.x = place.x + x * c + z * s
  out.z = place.z - x * s + z * c
  return out
}
/** Where the body is drawn: its place moved under its pelvis, turned by what the clip turned it. */
const drawnFrameOf = (body: { readonly skeleton: pure.Skeleton; readonly shown: Float64Array; readonly posed: pure.PosedSkeleton; readonly place: Place }): Place => {
  const { skeleton, shown, posed, place } = body
  const p = skeleton.index.get('pelvis')! * 3
  return { ...spotOf(place, posed.position[p]!, posed.position[p + 2]!), yaw: place.yaw + pure.turnedInClipOf(skeleton, shown, posed) }
}
/** The skeleton of a body as its rise, or its fall back out of it, (`down`) draws it `seconds` from now, in one of the two buffers it has (`slot`; asked every frame of a blow, nothing is made), `kicked` the reaction laid over it: what is struck is not where it was by the time the blow lands. */
export const createRisenAt = (sampleDown: ReturnType<typeof sampleDownOf>) => {
  const made = new Map<pure.Skeleton, readonly { readonly pose: Float64Array; readonly posed: pure.PosedSkeleton }[]>()
  return (skeleton: pure.Skeleton, down: DownState & { readonly from: Float64Array | null }, seconds: number, kicked: GroundKicked | null = null, slot: 0 | 1 = 0): pure.PosedSkeleton => {
    let slots = made.get(skeleton)
    if (!slots) made.set(skeleton, (slots = [0, 1].map(() => ({ pose: pure.createPose(skeleton), posed: pure.createPosedSkeleton(skeleton) }))))
    const { pose, posed } = slots[slot]!
    const { t } = down
    down.t = t + seconds
    const at = sampleDown(skeleton, down, pose, down.phase === 'fall' ? down.from : null)
    down.t = t
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, at.animation, at.t, posed)
    const goes = (): number => down.again && down.phase !== 'rise' ? down.again.foresee(down.phase === 'fall' ? t + seconds : down.again.motion.duration + t + seconds, posed) : 0
    const hangs = goes()
    if (kicked) {
      // over it, the pelvis where it lay, as it is drawn
      const p = skeleton.index.get('pelvis')! * 3
      const x = posed.position[p]!, z = posed.position[p + 2]!
      layGroundKicked(skeleton, pose, { ...kicked, t: kicked.t + (kicked.held ? 0 : seconds * (kicked.pace ?? 1)) })
      const { volume } = pure.ground.groundOf(skeleton)
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(volume, at.animation, at.t, posed)
      goes()
      pure.ground.shiftBody(volume, posed, x - posed.position[p]!, z - posed.position[p + 2]!)
      // curled up it hangs from the height the fall alone has it at (`FallAgain.keep`)
      const lift = down.again && down.phase !== 'rise' ? Math.max(0, hangs - posed.position[p + 1]!) : 0
      for (let j = 1; j < posed.position.length; j += 3) {
        posed.position[j] = posed.position[j]! + lift
        posed.end[j] = posed.end[j]! + lift
      }
    }
    return posed
  }
}
export type RisenAt = ReturnType<typeof createRisenAt>
const NEAREST: Spot = { x: 0, z: 0 }
const PART_AT: Spot = { x: 0, z: 0 }
/** What of a body on the floor is nearest to `to` along it: a joint of its trunk, its head or a leg, or the middle of one of their bones (world; the same object every time). */
export const nearestPartOf = (body: Rising & { readonly place: Place }, to: { readonly x: number; readonly z: number }): Readonly<Spot> => {
  const { skeleton, posed, place } = body
  const { position } = posed
  let nearest = Infinity
  for (let bone = 0; bone < PARTS.length; bone += 2) {
    const a = skeleton.index.get(PARTS[bone]!)! * 3
    const b = skeleton.index.get(PARTS[bone + 1]!)! * 3
    for (let share = 0; share <= 1; share += 0.5) {
      spotOf(place, position[a]! + (position[b]! - position[a]!) * share, position[a + 2]! + (position[b + 2]! - position[a + 2]!) * share, PART_AT)
      const far = Math.hypot(PART_AT.x - to.x, PART_AT.z - to.z)
      if (far >= nearest) continue
      nearest = far
      NEAREST.x = PART_AT.x
      NEAREST.z = PART_AT.z
    }
  }
  return NEAREST
}
/** The place from which the point (`x`, `z`) of the frame of a body turned `at.yaw` is at `at`. */
const placeUnder = (at: Place, x: number, z: number): Place => {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
  return { x: at.x - x * c - z * s, z: at.z + x * s - z * c, yaw: at.yaw }
}

type Drawn = Parameters<typeof drawnFrameOf>[0]
/** A body nearly up as one on its feet, drawn the same: its place, and its pose from it. */
export const stoodOf = (body: Drawn): { readonly place: Place; readonly pose: Float64Array } => {
  const { skeleton } = body
  const p = skeleton.index.get('pelvis')! * 3
  const pose = Float64Array.from(body.shown)
  pose[0] = 0
  pose[2] = 0
  return { place: placeUnder(drawnFrameOf(body), skeleton.reference[p]!, skeleton.reference[p + 2]!), pose }
}

/**
 * A body getting up goes back down from the pose it has: thrown along `away` (world) by `cause`, its clips not there yet, by the fall that felled it. The place it falls from and its new state, or null with no fall
 * ready; `least` is how long into a fall the body is drawn by its clip alone (seconds).
 */
export const fellAgainOf = (
  body: Drawn,
  fall: {
    readonly down: { readonly plan: { readonly request: { readonly cause: pure.FallCause } } }
    readonly cause: pure.FallCause
    readonly away: readonly [number, number]
    readonly handedness: pure.Handedness
    readonly least: number
    readonly requestOf: (request: pure.FallRequest) => pure.FallRequest
    readonly seedOf: (request: pure.FallRequest) => number
    readonly clipOf: (skeleton: pure.Skeleton, id: string) => { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence }
  },
): { readonly place: Place; readonly down: DownState & { readonly from: Float64Array } } | null => {
  const { skeleton, posed, shown } = body
  const at = drawnFrameOf(body)
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
  const [x, z] = fall.away
  const by = pure.fallAgainBy(skeleton, posed, fall.cause, [x * c - z * s, x * s + z * c])
  for (const cause of new Set([by.cause, fall.cause, fall.down.plan.request.cause])) {
    const readiness = fallReadinessOf(skeleton, cause, undefined, fall.handedness)
    if (!readiness) continue
    const request = fall.requestOf({ direction: by.direction, cause, energy: 1 })
    const seed = fall.seedOf(request)
    const plan = pure.fallOf(skeleton, fallRequestFor(request, readiness), seed, 'complete')
    if (!plan) continue
    const again = pure.fallAgainOf(skeleton, { plan, ...fall.clipOf(skeleton, plan.down), seed }, shown, posed.position[skeleton.index.get('pelvis')! * 3 + 1]!, fall.least)
    return {
      place: placeUnder(at, ...again.hips),
      down: { phase: 'fall', t: again.at, plan, from: Float64Array.from(shown), seed, motion: again.motion, again, ...(readiness === 'firm' ? { pending: request } : {}) },
    }
  }
  return null
}

/** CHOSEN: a kick whose clip lands its foot this near to a region (metres, the step in counted) gets there by the leg's own aiming. */
const KICK_NEAR = 0.15
/** The same measured on the leg itself (`shortOf`): half of what the room takes as landed (`KICK_TOLERANCE`), for what the body does meanwhile. */
const KICK_ON = 0.03
/** With no bare region the leg gets this near to (what the room takes as landed), the kick goes at one that another part covers: over somebody flat the player may stand too near for the foot to get to what is bare. */
const KICK_LANDS = 0.06
/** What a kick goes at on a body getting up: the bare regions of it under the look (`pure.createGroundPunchAim`), and their skin. */
export const createRisingAim = () => {
  const bare = pure.createGroundPunchAim()
  const skin = pure.createRegionAim()
  // one body, one region and one line, written over: a blow in flight asks for its point every frame
  const target = { skeleton: null as unknown as pure.Skeleton, posed: null as unknown as pure.PosedSkeleton, frame: { x: 0, y: 0, z: 0, yaw: 0 } }
  const one: pure.AimBody[] = [target]
  const asked: pure.AimRegion[] = []
  const toward = { eye: [0, 0, 0] as ArrayLike<number>, look: [0, -1, 0], origin: [0, 0, 0] as ArrayLike<number>, yaw: 0, opening: 180, max: Infinity, regions: asked }
  const aimed = (body: { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: Place }): pure.AimBody => {
    const { x, z, yaw } = body.place
    return { skeleton: body.skeleton, posed: body.posed, frame: { x, y: 0, z, yaw } }
  }
  /** The point of `region` toward `from` (world), `off` metres off its skin, into `into`, the body as `posed`. */
  const pointOf = (body: Parameters<typeof aimed>[0], region: pure.AimRegion, from: ArrayLike<number>, off: number, into: Float64Array, posed = body.posed): void => {
    target.skeleton = body.skeleton
    target.posed = posed
    target.frame.x = body.place.x
    target.frame.z = body.place.z
    target.frame.yaw = body.place.yaw
    asked[0] = region
    toward.eye = toward.origin = from
    skin.reset()
    const { point, normal } = skin.pick(one, toward)!
    for (let k = 0; k < 3; k++) into[k] = point[k]! + normal[k]! * off
  }
  const AT = new Float64Array(3)
  return {
    pointOf,
    /**
     * The kick (`feet`: the ones it may be, the one asked for first, and where the clip of each lands its foot, the kicker's frame) and the region it goes at: the first bare one from the look (of the legs, if
     * `legs`) that a foot gets to, else what a foot is nearest to. `line.from` is over the kicker's place; it steps in up to `stride`. `leg`, the clip chosen, reads
     * the body as the foot finds it at the clip's own contact (`met`) and so many seconds after, the ones of its step (`metIn`): what is bare now or then, where it is then, by how far short of it the leg stops (`reachTo`).
     */
    kickOf(body: Parameters<typeof aimed>[0], line: pure.GroundPunchLine, feet: readonly { readonly id: string; readonly point: ArrayLike<number> }[], stride: number, legs: boolean, leg?: { readonly met: Parameters<typeof aimed>[0]; readonly metIn: (seconds: number) => Parameters<typeof aimed>[0]; readonly reachTo: (id: string, at: ArrayLike<number>) => { readonly short: number; readonly left: number } }): { readonly id: string; readonly region: pure.AimRegion; /** The seconds its clip waits for the step in it gets there by (`kickStepSecondsOf`), 0 with none. */ readonly wait: number } {
      const low = { ...line, low: true }
      const regions = [...new Set([...(leg ? bare(aimed(leg.met), low).regions : []), ...bare(aimed(body), low).regions])]
      const limbs = regions.filter((region) => region.startsWith('shin') || region.startsWith('thigh'))
      const bared = regions.length ? regions : (['chest'] as const)
      // (a sweep at the legs, and at what else is bare with none of them near its foot)
      const covered = leg ? pure.GROUND_PUNCH_REGIONS.filter((region) => !bared.some((other) => other === region)) : []
      const among = new Set([...(legs ? limbs : []), ...bared, ...covered])
      let best = { id: feet[0]!.id, region: bared[0]! as pure.AimRegion, off: Infinity, wait: 0 }
      for (const region of among) {
        if (best.off <= KICK_LANDS && covered.includes(region)) break
        for (const { id, point } of feet) {
          let off: number
          let wait = 0
          if (leg) {
            pointOf(leg.met, region, line.from, 0, AT)
            const { short, left } = leg.reachTo(id, AT)
            off = short
            wait = kickStepSecondsOf(Math.min(left, stride))
            // it steps in for it: the body goes on getting up meanwhile
            if (wait > 0) {
              pointOf(leg.metIn(wait), region, line.from, 0, AT)
              off = leg.reachTo(id, AT).short
            }
          } else {
            pointOf(body, region, line.from, 0, AT)
            const past = Math.hypot(AT[0]! - line.from[0]!, AT[2]! - line.from[2]!) - Math.hypot(point[0]!, point[2]!)
            off = Math.hypot(past > 0 ? Math.max(0, past - stride) : past, AT[1]! - point[1]!)
          }
          if (off < best.off) best = { id, region, off, wait }
        }
        if (best.off <= (leg ? KICK_ON : KICK_NEAR)) break
      }
      return best
    },
  }
}
