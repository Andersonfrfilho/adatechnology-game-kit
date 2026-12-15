import type { Side } from './joints'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * The hand of the pure skeleton as a grip sees it (PR 4 of the animation plan): where a `HandPose` of game-contracts (the frame every tool of the kit asks its hand for) sits on the
 * wrist joint, and how the fingers close on a round haft. Pure: no three.js. Numbers are measured on the skeleton's own reference pose and bones, never written by hand.
 */

type Vec3 = readonly [number, number, number]
type Frame = { readonly x: Vec3; readonly y: Vec3; readonly z: Vec3 }

/**
 * The axes of a `HandPose` (x from the wrist to the knuckles, y the back of the hand, z toward the little finger of a right hand and toward the thumb of a left one) in the wrist joint's
 * frame. The reference pose has the fingers hanging (x = down), the palm toward the thigh (y = away from the body: +x on the left, -x on the right) and the thumb forward, so z is
 * forward on the left hand and backward on the right one.
 */
export const HAND_FRAME: Readonly<Record<Side, Frame>> = {
  L: { x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1] },
  R: { x: [0, -1, 0], y: [-1, 0, 0], z: [0, 0, -1] },
}

/** The turn of `HAND_FRAME` as a unit quaternion (x, y, z, w): hand-local to wrist-joint frame. */
export const handFrameQuaternion = (side: Side): [number, number, number, number] => {
  const { x, y, z } = HAND_FRAME[side]
  // rotation matrix with the three axes as columns
  const m00 = x[0], m10 = x[1], m20 = x[2]
  const m01 = y[0], m11 = y[1], m21 = y[2]
  const m02 = z[0], m12 = z[1], m22 = z[2]
  const trace = m00 + m11 + m22
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]
}

/** From the wrist joint to the middle of the palm along the hand's x, metres: half the way to the middle knuckle (the palm's `HandPose.position`). */
export const palmOfWrist = (skeleton: Skeleton, side: Side): number => {
  const wrist = skeleton.index.get(`wrist${side}`)!
  return Math.hypot(skeleton.endOffset[wrist * 3]!, skeleton.endOffset[wrist * 3 + 1]!, skeleton.endOffset[wrist * 3 + 2]!) / 2
}

/** What a closed fist is made of: a round haft along the hand's z, its axis through `along` from the palm's middle toward the fingers and `depth` out of the palm, `half` its radius. */
export type Haft = { readonly along: number; readonly depth: number; readonly half: number }

/** The angles a closed hand takes: the pose slots and their values (degrees), for `applyClosure`. */
export type Closure = {
  readonly slots: Int32Array
  readonly angles: Float64Array
  /** The finger and thumb joints a bone of which already touched or lay inside the haft when the joint was still open: nothing could be closed further there (names, empty when the haft fits). */
  readonly blocked: readonly string[]
  /** Per digit (index, middle, ring, little, thumb), the gap from its last bone to the haft once closed, metres (0 = touching; the thickest haft leaves the fingers short of the palm). */
  readonly gaps: Readonly<Record<string, number>>
}

const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb'] as const
const FINGER_STEP = 1
/** Radius of a bone as the mannequin draws it (`FINGER_OF_BREADTH`, `THUMB_OF_BREADTH`): the share of the breadth its loft takes. */
const FINGER_OF_BREADTH = 0.95
const THUMB_OF_BREADTH = 0.96

/** The 2D distance (in the plane across the haft) from the point (cx, cy) to the segment a-b. */
const distanceToSegment = (cx: number, cy: number, ax: number, ay: number, bx: number, by: number): number => {
  const dx = bx - ax
  const dy = by - ay
  const length2 = dx * dx + dy * dy
  const t = length2 > 1e-18 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / length2)) : 0
  return Math.sqrt((cx - ax - dx * t) ** 2 + (cy - ay - dy * t) ** 2)
}

/**
 * How a hand closes on a round haft: each digit, joint by joint from the knuckle out, flexes from open until its bone (and the straight bones beyond it, which a closing joint carries
 * first) would touch the haft, so the fingers wrap it and never go through it. The pose of the arm does not matter (the hand is measured at the reference pose, in its own frame), so
 * this is made once per hand, haft and body, not per frame. A digit whose first bone already lies in the haft is left open at that joint and named in `blocked`.
 */
export const closureOf = (skeleton: Skeleton, side: Side, haft: Haft): Closure => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const hand = skeleton.measures.sections.hand
  const wrist = skeleton.index.get(`wrist${side}`)!
  const palm = palmOfWrist(skeleton, side)
  const centre = [skeleton.reference[wrist * 3]!, skeleton.reference[wrist * 3 + 1]! - palm, skeleton.reference[wrist * 3 + 2]!]
  // the hand's frame at the reference pose: x = down, y = out (+x on the left), z along HAND_FRAME; a point's coordinates in it, from the palm's middle
  const { x: ax, y: ay, z: az } = HAND_FRAME[side]
  const at = (source: Float64Array, joint: number): [number, number, number] => {
    const d = [source[joint * 3]! - centre[0]!, source[joint * 3 + 1]! - centre[1]!, source[joint * 3 + 2]! - centre[2]!]
    return [d[0]! * ax[0] + d[1]! * ax[1] + d[2]! * ax[2], d[0]! * ay[0] + d[1]! * ay[1] + d[2]! * ay[2], d[0]! * az[0] + d[1]! * az[1] + d[2]! * az[2]]
  }
  const cx = haft.along
  const cy = -haft.depth
  const slots: number[] = []
  const angles: number[] = []
  const blocked: string[] = []
  const gaps: Record<string, number> = {}
  for (const digit of DIGITS) {
    const names = digit === 'thumb' ? ['thumbCMC', 'thumbMCP', 'thumbIP'] : [`${digit}MCP`, `${digit}PIP`, `${digit}DIP`]
    const joints = names.map((name) => skeleton.index.get(`${name}${side}`)!)
    const radius = (digit === 'thumb' ? (hand.thumbBreadth * THUMB_OF_BREADTH) / 2 : (hand.fingerBreadth * FINGER_OF_BREADTH) / 2) + haft.half
    // the joints' own slots in the order they close, from the knuckle out (the thumb's root bends out of the palm, its abduction stays as the pose has it)
    const closing: { slot: number; max: number; joint: number; name: string }[] = []
    names.forEach((name, k) => {
      const axes = skeleton.defs[joints[k]!]!.axes
      const order = ['flexion']
      for (const axisName of order) {
        const axisIndex = axes.findIndex((a) => a.name === axisName)
        closing.push({ slot: poseSlot(skeleton, `${name}${side}`, axisName), max: skeleton.max[joints[k]! * 3 + axisIndex]!, joint: k, name: `${name}${side}.${axisName}` })
      }
    })
    const clearance = (from: number): number => {
      // the bones from joint `from` on, as they are posed now
      poseSkeleton(skeleton, pose, posed, false)
      let least = Infinity
      for (let k = from; k < 3; k++) {
        const a = at(posed.position, joints[k]!)
        const b = k < 2 ? at(posed.position, joints[k + 1]!) : at(posed.end, joints[k]!)
        least = Math.min(least, distanceToSegment(cx, cy, a[0], a[1], b[0], b[1]) - radius)
      }
      return least
    }
    for (const step of closing) {
      let last = 0
      let hit = -1
      for (let angle = FINGER_STEP; angle <= step.max; angle += FINGER_STEP) {
        pose[step.slot] = angle
        if (clearance(step.joint) < 0) {
          hit = angle
          break
        }
        last = angle
      }
      if (hit >= 0) {
        // between the last clear angle and the first one in the haft
        let low = last
        let high = hit
        for (let i = 0; i < 12; i++) {
          const mid = (low + high) / 2
          pose[step.slot] = mid
          if (clearance(step.joint) < 0) high = mid
          else low = mid
        }
        last = low
      }
      pose[step.slot] = last
      if (last === 0 && hit === FINGER_STEP) blocked.push(step.name)
      slots.push(step.slot)
      angles.push(last)
    }
    poseSkeleton(skeleton, pose, posed, false)
    const tip = at(posed.end, joints[2]!)
    const prior = at(posed.position, joints[2]!)
    gaps[digit] = Math.max(0, distanceToSegment(cx, cy, prior[0], prior[1], tip[0], tip[1]) - radius)
  }
  return { slots: Int32Array.from(slots), angles: Float64Array.from(angles), blocked, gaps }
}

/** Writes a closure's angles into a pose (`closeHand` of a frame). No allocation. */
export const applyClosure = (closure: Closure, pose: Float64Array, share = 1): void => {
  for (let i = 0; i < closure.slots.length; i++) pose[closure.slots[i]!] = closure.angles[i]! * share
}

/**
 * The wrist joint a `HandPose` asks for: its orientation (hand-local to the body's frame, times the inverse of `HAND_FRAME`) and where it stands, the palm's middle `palmOfWrist` back
 * along the hand's x. `position` and `quaternion` in the frame of the posed skeleton (its root, not the world); written into `outPosition` and `outQuaternion`. No allocation.
 */
export const wristOfHand = (palm: number, side: Side, position: Vec3, quaternion: readonly [number, number, number, number], outPosition: Float64Array, outQuaternion: Float64Array): void => {
  const f = FRAME_QUATERNION[side]
  // Qw = Qh * conj(Qf)
  const [hx, hy, hz, hw] = quaternion
  const fx = -f[0], fy = -f[1], fz = -f[2], fw = f[3]
  const qx = hw * fx + hx * fw + hy * fz - hz * fy
  const qy = hw * fy - hx * fz + hy * fw + hz * fx
  const qz = hw * fz + hx * fy - hy * fx + hz * fw
  const qw = hw * fw - hx * fx - hy * fy - hz * fz
  outQuaternion[0] = qx
  outQuaternion[1] = qy
  outQuaternion[2] = qz
  outQuaternion[3] = qw
  // the palm's middle is (0, -palm, 0) from the wrist in the joint's frame: rotate it by Qw and take it from the palm's middle
  const px = 0
  const py = -palm
  const tx = 2 * (qy * 0 - qz * py)
  const ty = 2 * (qz * px - qx * 0)
  const tz = 2 * (qx * py - qy * px)
  outPosition[0] = position[0] - (px + qw * tx + qy * tz - qz * ty)
  outPosition[1] = position[1] - (py + qw * ty + qz * tx - qx * tz)
  outPosition[2] = position[2] - (0 + qw * tz + qx * ty - qy * tx)
}

const FRAME_QUATERNION: Readonly<Record<Side, readonly [number, number, number, number]>> = { L: handFrameQuaternion('L'), R: handFrameQuaternion('R') }
