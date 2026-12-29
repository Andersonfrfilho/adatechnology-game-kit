import { skeleton as pure } from '@adatechnology/game-characters'
import type { FightVitals, FightZone } from '@adatechnology/game-player'

/**
 * The player's kick at a body on the floor in the room (owner, 2026-12-21: "chutar quem está no chão"): near a body down (knocked out, or felled by a blow, a sweep, a shove), the kick key
 * throws the stomp or the low kick (`pure.groundKickKindOf`, by how far the part kicked lies) at the region the aim marks as the key is pressed (the mark of the screen and of the punches); with nothing marked, the head or the ribs, whichever is
 * nearer to the look (`groundKickChoiceOf`); the foot is aimed at the top of that region (the stomp) or its near side (the low kick) as the body lies, frame by frame (`groundKickWayOf`), and the body takes it:
 * the region's damage, its reaction laid over its lying pose (`pure.layGroundKickReaction`) and a push along the kick (`stepGroundKicked`).
 */

/** A body lying, as the room places it: its skeleton, its posed body in its own frame and where it lies (x, z, yaw: its frame's +z is its front, world (sin yaw, cos yaw)). */
export type LyingBody = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly x: number; readonly z: number; readonly yaw: number }
/** The player as the kick reads it: where it stands, its yaw (it looks along (-sin yaw, -cos yaw)), the height of its eyes and the pitch of its look (radians, negative down). */
export type Kicker = { readonly x: number; readonly z: number; readonly yaw: number; readonly eye: number; readonly pitch: number; /** How far it may step in for the kick, metres (0 without it). */ readonly step?: number }

/** The kick at a body down: which body (`index` of the list), its region, the kick and how far the part lies from the kicker's feet along the floor (metres). */
export type GroundKickChoice = { readonly index: number; readonly region: pure.GroundKickRegion; readonly kind: Extract<pure.KickKind, 'low' | 'stomp'>; readonly distance: number }

/** How far off the kicker's front a body down may lie and be kicked (degrees). */
export const GROUND_KICK_AHEAD = 60

const LOCAL = new Float64Array(6)
/** The tops of the head and of the ribs of `body` in the world, into `out` (head, then ribs). */
export const groundKickTopsOf = (body: LyingBody, out: Float64Array): Float64Array => {
  pure.groundKickPointsOf(body.skeleton, body.posed, LOCAL)
  const c = Math.cos(body.yaw)
  const s = Math.sin(body.yaw)
  for (let i = 0; i < 2; i++) {
    const x = LOCAL[i * 3]!
    const z = LOCAL[i * 3 + 2]!
    out[i * 3] = body.x + x * c + z * s
    out[i * 3 + 1] = LOCAL[i * 3 + 1]!
    out[i * 3 + 2] = body.z - x * s + z * c
  }
  return out
}

const TOPS = new Float64Array(6)
/**
 * The body down the kicker's kick goes for (`bodies`: null for a body on its feet), or null when none lies within the ground kick's reach ahead of it, or when the kicker does not look down
 * (`pitch` < 0). Only the region under the look is chosen (the head or the ribs); a body not looked at takes the nearer region, never a hit on a third part.
 */
export const groundKickChoiceOf = (kicker: Kicker, bodies: readonly (LyingBody | null)[]): GroundKickChoice | null => {
  // looking level or up (or far ahead) is the ordinary kick: the shortcut is for a look down at the floor
  if (kicker.pitch >= 0) return null
  const ahead = [-Math.sin(kicker.yaw), -Math.cos(kicker.yaw)] as const
  const look = [ahead[0] * Math.cos(kicker.pitch), Math.sin(kicker.pitch), ahead[1] * Math.cos(kicker.pitch)]
  const eye = [kicker.x, kicker.eye, kicker.z]
  let best: GroundKickChoice | null = null
  bodies.forEach((body, index) => {
    if (!body) return
    groundKickTopsOf(body, TOPS)
    const floorOf = (i: number): number => Math.hypot(TOPS[i * 3]! - kicker.x, TOPS[i * 3 + 2]! - kicker.z)
    // the region under the look; with the look on neither, the nearer one
    const aimed = pure.groundKickRegionOf(eye, look, TOPS)
    const region: pure.GroundKickRegion = aimed ?? (floorOf(0) <= floorOf(1) ? 'head' : 'ribs')
    const i = region === 'head' ? 0 : 1
    const distance = floorOf(i)
    const kind = pure.groundKickKindOf(distance) ?? (distance <= pure.GROUND_KICK.reach + (kicker.step ?? 0) ? 'low' : null)
    if (!kind || distance < 1e-6) return
    const cos = ((TOPS[i * 3]! - kicker.x) * ahead[0] + (TOPS[i * 3 + 2]! - kicker.z) * ahead[1]) / distance
    if (cos < Math.cos((GROUND_KICK_AHEAD * Math.PI) / 180)) return
    if (!best || distance < best.distance) best = { index, region, kind, distance }
  })
  return best
}

const AIM = pure.createRegionAim()
const SEEN: pure.AimBody[] = []
const DOWN = [0, -1, 0]
const EVERY_SIDE = 180
/** The top of a region is looked for from this high over the floor, and what lies in the way to it from this far out (metres). */
const OVERHEAD = 3
const OUTSIDE = 0.5
/** How steep the low kick may come at the region (radians over the floor), the first that finds it bare: level, over an arm or a leg beside it. */
const LOW_SLOPES = [0, Math.PI / 4] as const

/** The first of `regions` of `body` a line from `origin` along `look` comes to (world). */
const pickFrom = (body: LyingBody, origin: ArrayLike<number>, look: ArrayLike<number>, regions: readonly pure.AimRegion[]): pure.AimedRegion | null => {
  SEEN[0] = { skeleton: body.skeleton, posed: body.posed, frame: { x: body.x, y: 0, z: body.z, yaw: body.yaw } }
  AIM.reset()
  return AIM.pick(SEEN, { eye: origin, look, origin, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions })
}

/** The top of `region` of `body` as it lies (world), into `out`. */
export const groundRegionTopOf = (body: LyingBody, region: pure.AimRegion, out: Float64Array): Float64Array => {
  const only = [region]
  out[0] = body.x
  out[2] = body.z
  // from over the body, then from over the region itself
  for (let turn = 0; turn < 2; turn++) {
    out[1] = OVERHEAD
    out.set(pickFrom(body, out, DOWN, only)!.point)
  }
  return out
}

/**
 * Where the kick `kind` at `region` of `body` goes, from the kicker at (`x`, `z`): a point inside the region and the way it is come at from (world, unit): down on its top (the stomp), or from the kicker, level or
 * over what lies beside the region (the low kick).
 */
export const groundKickWayOf = (kind: Extract<pure.KickKind, 'low' | 'stomp'>, region: pure.AimRegion, body: LyingBody, x: number, z: number, point: Float64Array, from: Float64Array): void => {
  groundRegionTopOf(body, region, point)
  const top = point[1]!
  const dx = x - point[0]!
  const dz = z - point[2]!
  const length = Math.hypot(dx, dz) || 1
  for (const slope of kind === 'stomp' ? [Math.PI / 2] : LOW_SLOPES) {
    point[1] = top * (slope === 0 ? pure.GROUND_KICK.lowSide[groundKickPartOf(region)].height : 1)
    from[0] = (dx / length) * Math.cos(slope)
    from[1] = Math.sin(slope)
    from[2] = (dz / length) * Math.cos(slope)
    const first = pickFrom(body, [0, 1, 2].map((c) => point[c]! + from[c]! * OUTSIDE), [0, 1, 2].map((c) => -from[c]!), pure.AIM_REGIONS)
    if (first?.region === region) return
  }
}

/** Which of the two parts a kick was made for (`pure.GROUND_KICK`) `region` counts as: the head, or the rest of the body. */
export const groundKickPartOf = (region: pure.AimRegion): pure.GroundKickRegion => (groundReactionOf(region) === 'head' ? 'head' : 'ribs')

/** A body down taking a kick or a punch: the region, seconds since, the side of the body it came from (+1 its left), whether the body lies on its face, the way it is pushed (world, unit), how far (metres: a punch comes down on the body and does not move it) and how much of the push is done. */
export type GroundKicked = { readonly region: pure.GroundBlowRegion; t: number; readonly side: number; readonly prone: boolean; readonly way: readonly [number, number]; readonly push: number; done: number; /** The next frame shows `t` as it is: the time counts from the one after. */ held?: boolean; /** How fast its time runs (1 when left out). */ readonly pace?: number; /** The share of the reaction the player's legs leave each limb (`leaveLegsOut`; the whole of it when left out). */ limbs?: Record<pure.GroundLimb, number>; /** The reaction it takes over from, of another place: it goes as this one comes (`groundKickedOver`). */ readonly over?: { readonly region: pure.GroundBlowRegion; readonly side: number; readonly prone: boolean; readonly weight: number } }

/** The blow taken by `body` from who stands at (`x`, `z`), pushed `push` metres by it. */
export const groundKickedOf = (region: pure.GroundBlowRegion, body: LyingBody, x: number, z: number, push: number): GroundKicked => {
  const dx = body.x - x
  const dz = body.z - z
  const length = Math.hypot(dx, dz) || 1
  // the kicker in the body's frame: +x its left
  const side = Math.sign(-dx * Math.cos(body.yaw) + dz * Math.sin(body.yaw)) || 1
  return { region, t: 0, side, prone: pure.liesProne(body.skeleton, body.posed), way: [dx / length, dz / length], push, done: 0 }
}

/**
 * `kicked` on a body with the reaction to `last` still on it: the same one goes on from as far as that has it (from none, the body dropped 7 cm from under the fist); one of another place comes in over it (put
 * there whole in one frame, the neck jumped 15 cm from under the fist).
 */
export const groundKickedOver = (last: GroundKicked | null, kicked: GroundKicked): GroundKicked => {
  const left = last ? pure.groundKickReactionWeightOf(last.t) : 0
  if (!last || left <= 0) return kicked
  const { region, side, prone } = last
  // (the limbs go on from as far as the player's legs let them)
  const limbs = last.limbs && { limbs: last.limbs }
  if (region === kicked.region && side === kicked.side && prone === kicked.prone) return { ...kicked, ...limbs, t: left * pure.GROUND_KICK.rise, held: true }
  return { ...kicked, ...limbs, held: true, over: { region, side, prone, weight: left } }
}

/** Lays the reaction of `kicked` on `pose`, with what is left of the one it takes over from. */
export const layGroundKicked = (skeleton: pure.Skeleton, pose: Float64Array, { region, side, prone, t, over, limbs }: GroundKicked): void => {
  pure.layGroundKickReaction(skeleton, pose, region, side, pure.groundKickReactionWeightOf(t), prone, limbs)
  if (over) pure.layGroundKickReaction(skeleton, pose, over.region, over.side, over.weight * (1 - Math.min(1, t / pure.GROUND_KICK.rise)), over.prone, limbs)
}

/** A limb drawn in against the player's legs stops this deep in them, metres; the share of its way it gets back a second; the halvings that find it. CHOSEN. */
const PRESSED = 0.012
const GIVEN_BACK = 6
const HALVINGS = 4
/** The leg struck answers by this much whatever is in its way: it is all that shows the blow. CHOSEN. */
const STRUCK_LEAST = 0.4
/**
 * How far each limb is drawn in by the reaction of `kicked` (`GroundKicked.limbs`): an arm or a knee stops on the leg of the player kneeling there, whoever struck the body, it does not go through it. The head, the neck
 * and the trunk take the blow whole (owner: who is struck always shows it). `depthAt` lays the body with the reaction as it is and says how deep those legs are in it; the body is left laid.
 */
export const leaveLegsOut = (kicked: GroundKicked, dt: number, depthAt: () => number): void => {
  const last = kicked.limbs
  const from = last ?? { armL: 1, armR: 1, legL: 1, legR: 1 }
  const limbs = { ...from }
  kicked.limbs = limbs
  for (const limb of pure.GROUND_LIMBS) limbs[limb] = Math.min(1, from[limb] + GIVEN_BACK * dt)
  // (it begins with the room there is for the whole of it: as it comes the limb is not taken back)
  const { t } = kicked
  if (!last) kicked.t = Math.max(t, pure.GROUND_KICK.rise)
  const whole = depthAt()
  if (last && whole <= PRESSED) return
  const most = { ...limbs }
  // (taken back no faster than it came)
  const came = dt / pure.GROUND_KICK.rise
  const givenUp = came > 0 ? came / Math.max(came, pure.groundKickReactionWeightOf(t)) : 0
  const leastOf = (limb: pure.GroundLimb): number => Math.max(last ? from[limb] - givenUp : 0, limb === kicked.region ? STRUCK_LEAST : 0)
  if (whole > PRESSED) {
    for (const limb of pure.GROUND_LIMBS) limbs[limb] = Math.min(most[limb], Math.max(0, leastOf(limb)))
    // (legs in it with its limbs where they lie are not their doing)
    const least = Math.max(PRESSED, depthAt() + 1e-3)
    if (whole <= least) Object.assign(limbs, most)
    else for (const limb of pure.GROUND_LIMBS) {
      let low = limbs[limb], high = most[limb]
      if (high <= low) continue
      limbs[limb] = high
      if (depthAt() <= least) continue
      for (let turn = 0; turn < HALVINGS; turn++) {
        limbs[limb] = (low + high) / 2
        if (depthAt() > least) high = limbs[limb]
        else low = limbs[limb]
      }
      limbs[limb] = low
    }
  }
  kicked.t = t
  depthAt()
}

/** One frame (`dt` s) of a ground kick taken: the push along the kick moves `place` (smooth, `push` metres in all); false once the reaction is over. */
export const stepGroundKicked = (kicked: GroundKicked, place: { x: number; z: number }, dt: number): boolean => {
  if (kicked.held) kicked.held = false
  else kicked.t += dt * (kicked.pace ?? 1)
  const u = Math.min(1, kicked.t / pure.GROUND_KICK.seconds)
  const done = u * u * (3 - 2 * u)
  const by = (done - kicked.done) * kicked.push
  kicked.done = done
  place.x += kicked.way[0] * by
  place.z += kicked.way[1] * by
  return kicked.t < pure.GROUND_KICK.seconds
}

/** What a ground kick at its contact did: stopped short (`missed`), or taken (the damage it did, whether it knocked the body out, and whether the body was out already: no damage then). */
export type GroundKickResult =
  | { readonly outcome: 'missed' }
  | { readonly outcome: 'taken'; readonly damage: number; readonly knockout: boolean; readonly unconscious: boolean; readonly kicked: GroundKicked }

/**
 * The ground kick at its contact on `lying` (null: it got up meanwhile = missed), the foot `short` metres off the point aimed at (over `tolerance` = missed), the kicker at (`x`, `z`). The damage is
 * the one every blow of the room takes (`FightVitals.take`, zone head or ribs, `force`): `game-characters`' damage module (`damage/`) resolves bullets, blades and blasts on a body state and has no
 * table for a blunt kick or a stomp, so no second rule is made; the zone health and the forces are chosen there (no source opened gives them), not measured. A body knocked out already takes no
 * damage (its health stays where it is, never under 0) but is still moved by the kick.
 */
export const groundKickResultOf = (
  input: { readonly vitals: FightVitals; readonly region: pure.GroundBlowRegion; /** The vitals' zone of it; left out, the region's own. */ readonly zone?: FightZone; readonly force: number; readonly lying: LyingBody | null; readonly short: number; readonly tolerance: number; readonly x: number; readonly z: number },
): GroundKickResult => {
  const { vitals, region, lying } = input
  if (!lying || input.short > input.tolerance) return { outcome: 'missed' }
  const kicked = groundKickedOf(region, lying, input.x, input.z, pure.GROUND_KICK.push[region === 'head' ? 'head' : 'ribs'])
  if (vitals.state.knockedOut) return { outcome: 'taken', damage: 0, knockout: false, unconscious: true, kicked }
  const taken = vitals.take({ zone: input.zone ?? (region === 'head' ? 'head' : 'ribs'), force: input.force, blocked: false })
  vitals.state.health = Math.max(0, vitals.state.health)
  return { outcome: 'taken', damage: taken.damage, knockout: Boolean(taken.knockout), unconscious: false, kicked }
}

/** What a body on the floor answers a punch or a kick to `region` with: the head turns away and the trunk curls up as under a kick, the hips turn, the arm or the leg hit is drawn in. */
export const groundReactionOf = (region: pure.AimRegion): pure.GroundBlowRegion => {
  const answer = pure.punchAnswerOf(region)
  if (answer === 'head') return 'head'
  const side = region.endsWith('L') ? 'L' : 'R'
  if (answer === 'leg') return `leg${side}`
  if (region.startsWith('upperArm')) return `arm${side}`
  return region === 'pelvis' ? 'hips' : 'ribs'
}

/** A punch at a body on the floor that landed: the body, the region it counted on, the vitals' zone, the health it took (0 on a body out cold, as a kick) and the reaction it played. */
export type GroundPunchLanded = { readonly body: string; readonly region: pure.AimRegion; readonly zone: FightZone; readonly damage: number; readonly reaction: pure.GroundBlowRegion }

/** The punch at its contact on `lying`: the damage of every blow of the room (`FightVitals.take`), and the region's reaction (a body out cold is moved by it too, as by a kick); the puncher at (`x`, `z`). */
export const groundPunchResultOf = (
  input: { readonly vitals: FightVitals; readonly region: pure.AimRegion; readonly zone: FightZone; readonly force: number; readonly lying: LyingBody; readonly x: number; readonly z: number },
): { readonly damage: number; readonly knockout: boolean; readonly kicked: GroundKicked } => {
  const { vitals, region, zone, force, lying } = input
  const reaction = groundReactionOf(region)
  // the trunk curls up from the frame after the contact: the fist is drawn on it as it lay (a leg is drawn up to the fist, not into it)
  const kicked = { ...groundKickedOf(reaction, lying, input.x, input.z, 0), held: !reaction.startsWith('leg') }
  if (vitals.state.knockedOut) return { damage: 0, knockout: false, kicked }
  const taken = vitals.take({ zone, force, blocked: false })
  vitals.state.health = Math.max(0, vitals.state.health)
  return { damage: taken.damage, knockout: Boolean(taken.knockout), kicked }
}
