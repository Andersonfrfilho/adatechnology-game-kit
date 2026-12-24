import { skeleton as pure } from '@adatechnology/game-characters'
import type { FightVitals, FightZone } from '@adatechnology/game-player'

/**
 * The player's kick at a body on the floor in the room (owner, 2026-12-21: "chutar quem está no chão"): near a body down (knocked out, or felled by a blow, a sweep, a shove), the kick key
 * throws the stomp or the low kick (`pure.groundKickKindOf`, by how far the part kicked lies) at the head or the ribs, the one under the look (`pure.groundKickRegionOf`; the nearer when the
 * look is on neither); the foot is aimed at the top of that part (the stomp) or its near side (the low kick) as the body lies, frame by frame (`groundKickWayOf`), and the body takes it:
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

/** Where the kick `kind` at `region` of `body` goes, from the kicker at (`x`, `z`): a point inside the part and the way it is come at from (world, unit): down on its top (the stomp), level from the kicker (the low kick). */
export const groundKickWayOf = (kind: Extract<pure.KickKind, 'low' | 'stomp'>, region: pure.GroundKickRegion, body: LyingBody, x: number, z: number, point: Float64Array, from: Float64Array): void => {
  groundKickTopsOf(body, TOPS)
  const i = region === 'head' ? 0 : 3
  const dx = x - TOPS[i]!
  const dz = z - TOPS[i + 2]!
  const length = Math.hypot(dx, dz) || 1
  point[0] = TOPS[i]!
  point[1] = TOPS[i + 1]! * (kind === 'low' ? pure.GROUND_KICK.lowSide[region].height : 1)
  point[2] = TOPS[i + 2]!
  from[0] = kind === 'low' ? dx / length : 0
  from[1] = kind === 'low' ? 0 : 1
  from[2] = kind === 'low' ? dz / length : 0
}

/** A body down taking a kick or a punch: the region, seconds since, the side of the body it came from (+1 its left), whether the body lies on its face, the way it is pushed (world, unit), how far (metres: a punch comes down on the body and does not move it) and how much of the push is done. */
export type GroundKicked = { readonly region: pure.GroundBlowRegion; t: number; readonly side: number; readonly prone: boolean; readonly way: readonly [number, number]; readonly push: number; done: number }

/** The blow taken by `body` from who stands at (`x`, `z`), pushed `push` metres by it. */
export const groundKickedOf = (region: pure.GroundBlowRegion, body: LyingBody, x: number, z: number, push: number): GroundKicked => {
  const dx = body.x - x
  const dz = body.z - z
  const length = Math.hypot(dx, dz) || 1
  // the kicker in the body's frame: +x its left
  const side = Math.sign(-dx * Math.cos(body.yaw) + dz * Math.sin(body.yaw)) || 1
  return { region, t: 0, side, prone: pure.liesProne(body.skeleton, body.posed), way: [dx / length, dz / length], push, done: 0 }
}

/** One frame (`dt` s) of a ground kick taken: the push along the kick moves `place` (smooth, `push` metres in all); false once the reaction is over. */
export const stepGroundKicked = (kicked: GroundKicked, place: { x: number; z: number }, dt: number): boolean => {
  kicked.t += dt
  const u = Math.min(1, kicked.t / pure.GROUND_KICK.seconds)
  const done = u * u * (3 - 2 * u)
  const by = (done - kicked.done) * kicked.push
  kicked.done = done
  place.x += kicked.way[0] * by
  place.z += kicked.way[1] * by
  return kicked.t < pure.GROUND_KICK.seconds
}

/** A body of the room as it lies on the floor (down, lying or falling), or null on its feet (`LyingBody`). */
export const lyingOf = (other: { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number }; readonly npc?: { readonly down: { readonly phase: string } | null } | null }): LyingBody | null => {
  const phase = other.npc?.down?.phase
  return phase === 'lie' || phase === 'fall' ? { skeleton: other.skeleton, posed: other.posed, x: other.place.x, z: other.place.z, yaw: other.place.yaw } : null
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
  input: { readonly vitals: FightVitals; readonly region: pure.GroundKickRegion; readonly force: number; readonly lying: LyingBody | null; readonly short: number; readonly tolerance: number; readonly x: number; readonly z: number },
): GroundKickResult => {
  const { vitals, region, lying } = input
  if (!lying || input.short > input.tolerance) return { outcome: 'missed' }
  const kicked = groundKickedOf(region, lying, input.x, input.z, pure.GROUND_KICK.push[region])
  if (vitals.state.knockedOut) return { outcome: 'taken', damage: 0, knockout: false, unconscious: true, kicked }
  const taken = vitals.take({ zone: region === 'head' ? 'head' : 'ribs', force: input.force, blocked: false })
  vitals.state.health = Math.max(0, vitals.state.health)
  return { outcome: 'taken', damage: taken.damage, knockout: Boolean(taken.knockout), unconscious: false, kicked }
}

/** What a body on the floor answers a punch to `region` with: the head turns away and the trunk curls up as under a kick, the hips turn, the arm or the leg hit is drawn in. */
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
  const kicked = groundKickedOf(groundReactionOf(region), lying, input.x, input.z, 0)
  if (vitals.state.knockedOut) return { damage: 0, knockout: false, kicked }
  const taken = vitals.take({ zone, force, blocked: false })
  vitals.state.health = Math.max(0, vitals.state.health)
  return { damage: taken.damage, knockout: Boolean(taken.knockout), kicked }
}
