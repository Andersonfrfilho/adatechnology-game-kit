import { skeleton as pure } from '@adatechnology/game-characters'
import type { LyingFootprint } from '@adatechnology/game-crowd'

/**
 * A walker of the street on its feet again where its getting up left it (owner, 2026-12-21: "quando ele sobe, totalmente pisca e teletransporta para um local perto de onde caiu, em vez de se
 * levantar no mesmo lugar"). Measured (`tests/mannequin-street-rise.test.ts`): the getting up ends with the pelvis 0.2 m from the flow's body, carried there by the clip's root; the drawing then
 * kept that root in the standing pose and the flow walked its body the same 0.2 m at `shiftSpeed` (5 cm a frame), so the body slid 20 cm in four frames, and jumped back once it walked again.
 * Now the root goes into the place: the standing pose has none, and the body is drawn where it rose until the flow's body is there (or, held by something in the way, it glides to it in
 * `RISE_CARRY_SECONDS`).
 */

/** Where a walker rose (world x and z), how far that was from the flow's body then, and the seconds since. */
export type RiseCarry = { readonly x: number; readonly z: number; readonly reach: number; t: number }

/** The seconds the drawing takes to come back onto a flow body that could not reach where the walker rose (chosen: longer than the shift takes, `PedestrianNumbers.shiftSeconds`). */
export const RISE_CARRY_SECONDS = 0.8

export const riseCarryOf = (x: number, z: number, agentX: number, agentZ: number): RiseCarry => ({ x, z, reach: Math.hypot(x - agentX, z - agentZ), t: 0 })

/** Where to draw the walker this frame (world x and z): where it rose, never farther from the flow's body than a reach that shrinks to none; null once it is on the flow's body. */
export const carriedPlace = (carry: RiseCarry, agentX: number, agentZ: number, dt: number): readonly [number, number] | null => {
  carry.t += dt
  const most = carry.reach * Math.max(0, 1 - carry.t / RISE_CARRY_SECONDS)
  const dx = carry.x - agentX
  const dz = carry.z - agentZ
  const d = Math.hypot(dx, dz)
  if (most <= 0 || d < 1e-4) return null
  const k = d > most ? most / d : 1
  return [agentX + dx * k, agentZ + dz * k]
}

/**
 * Where a walker down lies on the floor as it is drawn (owner, 2026-12-21: "quando eles caem, pessoas atravessam parte deles"): from between its ankles to its head, world x and z (its posed
 * skeleton turned by its yaw and set at its place), for the flow's `lieAt`: the floor the others step round is the one the body is drawn on, through the fall, the lie and the getting up; and how high it still is (its highest joint), so what bars the way comes down and up with it.
 */
export const drawnFootprintOf = (
  skeleton: { readonly index: ReadonlyMap<string, number> },
  { position, end }: { readonly position: Float64Array; readonly end: Float64Array },
  place: { readonly x: number; readonly z: number; readonly yaw: number },
  radius: number,
): LyingFootprint => {
  const world = (joint: string): readonly [number, number] => {
    const i = (skeleton.index.get(joint) ?? 0) * 3
    const x = position[i]!
    const z = position[i + 2]!
    const c = Math.cos(place.yaw)
    const s = Math.sin(place.yaw)
    return [place.x + x * c + z * s, place.z - x * s + z * c]
  }
  let height = 0
  for (let k = 1; k < position.length; k += 3) height = Math.max(height, position[k]!, end[k]!)
  const l = world('ankleL')
  const r = world('ankleR')
  return { from: [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], to: world('head'), radius, height }
}

/**
 * How far the getting up's clip is moved over the floor (the body's frame, x and z) to begin where the fall left the body (owner, 2026-12-22: "pisca e teletransporta"). A ground clip begins where
 * the one it was made to follow ends (`startsWhere`), and one rise follows several falls: `get_up` follows `lie_down`, whose lying body is 1.07 m ahead of where a push from behind lays it
 * (`shove_fall_prone`), and the body leapt that far in the first frame of its getting up. The same posture ends the one and begins the other, so the pelvis says where the whole body goes.
 * `posed` is the body as it lay (its last frame drawn) and is written over, as `scratch` is (a pose): the frame's own pose comes after.
 */
export const riseOriginOf = (
  skeleton: pure.Skeleton,
  animation: pure.ground.GroundAnimation,
  compiled: pure.CompiledSequence,
  posed: pure.PosedSkeleton,
  scratch: Float64Array,
): readonly [number, number] => {
  const pelvis = skeleton.index.get('pelvis')! * 3
  const x = posed.position[pelvis]!
  const z = posed.position[pelvis + 2]!
  pure.samplePose(compiled, 0, scratch)
  pure.poseSkeleton(skeleton, scratch, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, 0, posed)
  return [x - posed.position[pelvis]!, z - posed.position[pelvis + 2]!]
}
