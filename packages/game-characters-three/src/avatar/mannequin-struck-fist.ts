import { skeleton as pure } from '@adatechnology/game-characters'

type Side = 'L' | 'R'
type Stand = boolean | 'airborne'
type Fist = { hand: Side; guard: ArrayLike<number>; knuckle: ArrayLike<number>; shoulder: ArrayLike<number>; other?: ArrayLike<number> }

/** What the player's fist needs to end on the skin when its legs or the body it goes to move: it is thrown from the pelvis its legs carry, and goes on with the body struck. */
export type StruckFist = {
  /**
   * `fist` (its clip's, on the clip's own legs) as the legs of `pose` carry it: walking, the pelvis is the gait's (`Fight.mask`), turned up to 13 degrees off the clip's, and with it the whole trunk. Aimed from
   * where the clip has it, the fist ended up to 10 cm from its goal. `clip` is the layer's pose, `weight` how much of it the body takes.
   */
  onLegs(fist: pure.StrikeFist, pose: Float64Array, clip: Float64Array, weight: number, stand: Stand): pure.StrikeFist
  /** Moves the knuckles of `hand` by `way` (the body's frame, metres) with the arm alone, `pose` in place. */
  carry(pose: Float64Array, hand: Side, way: ArrayLike<number>): void
}

export const createStruckFist = (skeleton: pure.Skeleton, legs: Uint8Array): StruckFist => {
  const pelvis = skeleton.index.get('pelvis')!
  const drawn = pure.createPosedSkeleton(skeleton)
  const ownLegs = pure.createPosedSkeleton(skeleton)
  const onClip = pure.createPose(skeleton)
  const rest = pure.createPose(skeleton)
  const turn = new Float64Array(4)
  const target = new Float64Array(3)
  const one = Float64Array.of(1)
  const point = (): Float64Array => new Float64Array(3)
  // one for each hand: the blow before goes back to the guard from its own while the next one is thrown
  const fists: Readonly<Record<Side, Fist & { readonly places: readonly [Float64Array, Float64Array, Float64Array, Float64Array] }>> = {
    L: { hand: 'L', guard: point(), knuckle: point(), shoulder: point(), places: [point(), point(), point(), point()] },
    R: { hand: 'R', guard: point(), knuckle: point(), shoulder: point(), places: [point(), point(), point(), point()] },
  }
  const solvers: Partial<Record<Side, pure.interaction.ReachSolver>> = {}
  const solverOf = (side: Side): pure.interaction.ReachSolver => {
    const joint = `middleMCP${side}`
    const j = skeleton.index.get(joint)! * 3
    const { reference: r } = skeleton
    return (solvers[side] ??= pure.interaction.createReachSolver(skeleton, [`shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`], [{ joint, at: [r[j]!, r[j + 1]!, r[j + 2]!] }], [], false))
  }
  /** `from`, a place of the body on the clip's legs, on the legs drawn: turned and moved with the pelvis. */
  const carried = (from: ArrayLike<number>, out: Float64Array): Float64Array => {
    const p = pelvis * 3
    const x = from[0]! - ownLegs.position[p]!, y = from[1]! - ownLegs.position[p + 1]!, z = from[2]! - ownLegs.position[p + 2]!
    const [qx, qy, qz, qw] = turn as ArrayLike<number> as readonly [number, number, number, number]
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
    out[0] = drawn.position[p]! + x + qw * tx + qy * tz - qz * ty
    out[1] = drawn.position[p + 1]! + y + qw * ty + qz * tx - qx * tz
    out[2] = drawn.position[p + 2]! + z + qw * tz + qx * ty - qy * tx
    return out
  }
  return {
    onLegs(fist, pose, clip, weight, stand) {
      for (let k = 0; k < pose.length; k++) onClip[k] = legs[k] ? pose[k]! + (clip[k]! - pose[k]!) * weight : pose[k]!
      pure.poseSkeleton(skeleton, pose, drawn, stand)
      pure.poseSkeleton(skeleton, onClip, ownLegs, stand)
      // the turn from the pelvis of the clip's legs to the one drawn: now * inverse(clip)
      const o = pelvis * 4
      const [ax, ay, az, aw] = drawn.orientation.subarray(o, o + 4) as ArrayLike<number> as readonly [number, number, number, number]
      const [bx, by, bz, bw] = ownLegs.orientation.subarray(o, o + 4) as ArrayLike<number> as readonly [number, number, number, number]
      turn[0] = -aw * bx + ax * bw - ay * bz + az * by
      turn[1] = -aw * by + ax * bz + ay * bw - az * bx
      turn[2] = -aw * bz - ax * by + ay * bx + az * bw
      turn[3] = aw * bw + ax * bx + ay * by + az * bz
      const out = fists[fist.hand]
      out.guard = carried(fist.guard, out.places[0])
      out.knuckle = carried(fist.knuckle, out.places[1])
      out.shoulder = carried(fist.shoulder, out.places[2])
      if (fist.other) out.other = carried(fist.other, out.places[3])
      else delete out.other
      return out
    },
    carry(pose, hand, way) {
      const solver = solverOf(hand)
      solver.pointsOf(pose, target)
      for (let c = 0; c < 3; c++) target[c] = target[c]! + way[c]!
      rest.set(pose)
      solver.solve(pose, target, one, rest)
    },
  }
}
