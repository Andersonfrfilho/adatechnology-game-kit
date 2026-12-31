import { skeleton as pure } from '@adatechnology/game-characters'

import type { ArmsAround } from './arms-around'
import { armLengthOf, toFrame, toWorld } from './mannequin-shove-palms'

type Side = 'L' | 'R'
type Stand = boolean | 'airborne'
type Fist = { hand: Side; guard: ArrayLike<number>; knuckle: ArrayLike<number>; shoulder: ArrayLike<number>; other?: ArrayLike<number> }

/** Where the body is drawn: its pose, and its root in the world. */
type Drawn = { readonly posed: pure.PosedSkeleton; readonly frame: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }; readonly around: ArmsAround | null }
type CarryParams = Drawn & { readonly pose: Float64Array; readonly hand: Side; /** The body's frame, metres. */ readonly way: ArrayLike<number>; readonly stand: Stand }

/** The arm is asked to go no farther than this share of its length, as the arm of the blow (`pure.createStrikeArm`): past it the elbow snaps straight. */
export const STRUCK_REACH = 0.99
/** How much of the way the fist goes when all of it takes the arm into somebody. */
const SHARES = [1, 0.5, 0.25] as const
/** The share of the spine's twist that may be used, so no joint is pressed against its end (as `FOOTING`). */
const TWIST_SHARE = 0.93
/** Where along the forearm it is kept out of the bodies (from the elbow to the wrist). */
const FOREARM_AT = [0.25, 0.5, 0.75, 1] as const
/** How much deeper in another body than it was the arm may be, and how deep in the player's own an arm only rests on it (as `pure.createArmClearance`), metres. */
const DEEPER = 1e-3
const OWN_TOUCH = 0.005
const OWN_PARTS = { torso: true, head: true } as const

/** What the player's fist needs to end on the skin when its legs or the body it goes to move: it is thrown from the chest its legs carry, and goes on with the body struck. */
export type StruckFist = {
  /**
   * The trunk of a blow over legs that walk faces where its clip has it: the hips turn with the step and the loin takes it back, as far as it goes, `share` of it. Turned with them, the shoulders
   * were up to 19 degrees off the clip's on every other step, and the second palm of a shove stopped 11 cm off the chest.
   */
  squareTrunk(pose: Float64Array, clip: Float64Array, share: number): void
  /**
   * `fist` (its clip's, on the clip's own legs) as the legs of `pose` carry it: walking, the pelvis is the gait's (`Fight.mask`), turned up to 13 degrees off the clip's, and with it the whole trunk. Aimed from
   * where the clip has it, the fist ended up to 10 cm from its goal. `clip` is the layer's pose, `weight` how much of it the body takes.
   */
  onLegs(fist: pure.StrikeFist, pose: Float64Array, clip: Float64Array, weight: number, stand: Stand): pure.StrikeFist
  /** The arm of `hand` as it is drawn at the contact, on the bodies as they stood when it was aimed: what `carry` takes it no deeper than. */
  landed(hand: Side, drawn: Drawn): void
  /**
   * Moves the knuckles of `hand` by `way` with the arm alone, `pose` and `posed` in place, within the arm's reach. Where that takes the hand or the forearm deeper in a body, the player's own too, than it is now
   * (or, no longer touching, than it was at the contact), it goes a part of the way, or stays (false: nothing moved).
   */
  carry(params: CarryParams): boolean
}

export const createStruckFist = (skeleton: pure.Skeleton, legs: Uint8Array): StruckFist => {
  const pelvis = skeleton.index.get('pelvis')!
  const chest = skeleton.index.get('thoracic')!
  /** The slots of the turns about the vertical and their way: the hips', then the loin's and the chest's with the share each takes back. */
  const turnOf = (j: number) => ({ at: skeleton.slot[j]! + 2, way: skeleton.axis[j * 9 + 7]!, most: skeleton.max[j * 3 + 2]! * TWIST_SHARE })
  const hips = turnOf(pelvis)
  const spine = [turnOf(skeleton.index.get('lumbar')!), turnOf(chest)] as const
  const spineMost = spine[0].most + spine[1].most
  const drawn = pure.createPosedSkeleton(skeleton)
  const ownLegs = pure.createPosedSkeleton(skeleton)
  const onClip = pure.createPose(skeleton)
  const rest = pure.createPose(skeleton)
  const turn = new Float64Array(4)
  const target = new Float64Array(3)
  const shoulderAt = new Float64Array(3)
  const from = new Float64Array(3)
  const one = Float64Array.of(1)
  const shell = pure.interaction.bodyShellOf(skeleton)
  /** The points of each arm that keep out: along the forearm, then the joints of the closed fist; `a` and `b` their joints, `u` the share from one to the other, `r` how thick the arm is there. */
  const pointsOf = (side: Side): readonly { readonly a: number; readonly b: number; readonly u: number; readonly r: number }[] => {
    const elbow = skeleton.index.get(`elbow${side}`)!, wrist = skeleton.index.get(`wrist${side}`)!
    const { mid, distal } = skeleton.measures.sections.forearm
    const fist = pure.fistPointsOf(skeleton, side)
    return [...FOREARM_AT.map((u) => ({ a: elbow, b: wrist, u, r: Math.min(...(u > 0.5 ? [distal.breadth, distal.depth] : [mid.breadth, mid.depth])) / 2 })), ...fist.joints.map((j) => ({ a: j, b: j, u: 0, r: fist.thick }))]
  }
  const arms = { L: pointsOf('L'), R: pointsOf('R') } as const
  /** How deep the forearm and the fist are in the other bodies, then in the player's own: at the contact, before the fist goes on (then the most it may be), and after. */
  const atContact = new Float64Array(4)
  const before = new Float64Array(4)
  const after = new Float64Array(4)
  const local = new Float64Array(3)
  const world = new Float64Array(3)
  const theirs = new Float64Array(3)
  const readDepths = (hand: Side, { posed, frame, around }: Drawn, count: number, out: Float64Array): void => {
    const p = posed.position
    out.fill(0)
    arms[hand].forEach(({ a, b, u, r }, k) => {
      const part = k < FOREARM_AT.length ? 0 : 1
      for (let c = 0; c < 3; c++) local[c] = p[a * 3 + c]! + (p[b * 3 + c]! - p[a * 3 + c]!) * u
      toWorld(frame, local, world)
      for (let i = 0; i < count; i++) {
        const body = around!.bodies[i]!
        toFrame(body, world, theirs)
        out[part] = Math.max(out[part]!, pure.interaction.depthIn(pure.interaction.bodyShellOf(body.skeleton), body.posed, theirs[0]!, theirs[1]!, theirs[2]!, undefined, r))
      }
      out[part + 2] = Math.max(out[part + 2]!, pure.interaction.depthIn(shell, posed, local[0]!, local[1]!, local[2]!, OWN_PARTS, r))
    })
  }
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
  /** `from`, a place of the body on the clip's legs, on the legs drawn: turned and moved with the chest. */
  const carried = (from: ArrayLike<number>, out: Float64Array): Float64Array => {
    const p = chest * 3
    const x = from[0]! - ownLegs.position[p]!, y = from[1]! - ownLegs.position[p + 1]!, z = from[2]! - ownLegs.position[p + 2]!
    const qx = turn[0]!, qy = turn[1]!, qz = turn[2]!, qw = turn[3]!
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
    out[0] = drawn.position[p]! + x + qw * tx + qy * tz - qz * ty
    out[1] = drawn.position[p + 1]! + y + qw * ty + qz * tx - qx * tz
    out[2] = drawn.position[p + 2]! + z + qw * tz + qx * ty - qy * tx
    return out
  }
  return {
    squareTrunk(pose, clip, share) {
      const turned = (pose[hips.at]! - clip[hips.at]!) * hips.way * share
      for (const { at, way, most } of spine) {
        const now = pose[at]!, to = now - turned * way * (most / spineMost)
        // one the clip has past that already stays there
        pose[at] = Math.max(Math.min(-most, now), Math.min(Math.max(most, now), to))
      }
    },
    onLegs(fist, pose, clip, weight, stand) {
      for (let k = 0; k < pose.length; k++) onClip[k] = legs[k] || spine.some(({ at }) => at === k) ? pose[k]! + (clip[k]! - pose[k]!) * weight : pose[k]!
      pure.poseSkeleton(skeleton, pose, drawn, stand)
      pure.poseSkeleton(skeleton, onClip, ownLegs, stand)
      // the turn from the chest on the clip's legs to the one drawn: now * inverse(clip)
      const o = chest * 4
      const now = drawn.orientation, own = ownLegs.orientation
      const ax = now[o]!, ay = now[o + 1]!, az = now[o + 2]!, aw = now[o + 3]!
      const bx = own[o]!, by = own[o + 1]!, bz = own[o + 2]!, bw = own[o + 3]!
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
    landed(hand, drawnNow) {
      readDepths(hand, drawnNow, drawnNow.around?.count() ?? 0, atContact)
    },
    carry(params) {
      const { pose, posed, hand, way, stand, around } = params
      const solver = solverOf(hand)
      const count = around?.count() ?? 0
      readDepths(hand, params, count, before)
      // still in somebody where it is, it has no call to go deeper; off the skin, it goes as deep as it had landed
      for (let k = 0; k < 4; k++) before[k] = DEEPER + Math.max(before[k]!, k > 1 ? OWN_TOUCH : before[k]! > DEEPER ? 0 : atContact[k]!)
      const j = skeleton.index.get(`shoulder${hand}`)! * 3
      solver.pointsOf(pose, from)
      // (as the solver poses it, not lowered onto its soles as `posed` is: 6 cm between the two in a punch, 44 crouched)
      for (let c = 0; c < 3; c++) shoulderAt[c] = solver.posed.position[j + c]!
      rest.set(pose)
      for (const share of SHARES) {
        let far = 0
        let was = 0
        for (let c = 0; c < 3; c++) {
          target[c] = from[c]! + way[c]! * share - shoulderAt[c]!
          far += target[c]! ** 2
          was += (from[c]! - shoulderAt[c]!) ** 2
        }
        // (an arm already straighter than that is not drawn back)
        const most = Math.max(STRUCK_REACH * armLengthOf(skeleton, hand), Math.sqrt(was))
        const held = Math.min(1, most / Math.max(1e-6, Math.sqrt(far)))
        for (let c = 0; c < 3; c++) target[c] = shoulderAt[c]! + target[c]! * held
        solver.solve(pose, target, one, rest)
        pure.poseSkeleton(skeleton, pose, posed, stand)
        readDepths(hand, params, count, after)
        if (after.every((depth, k) => depth <= before[k]!)) return true
        pose.set(rest)
      }
      pure.poseSkeleton(skeleton, pose, posed, stand)
      return false
    },
  }
}
