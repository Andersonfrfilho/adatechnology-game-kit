import { bodyShellOf, shellPoints } from './interaction/shell'
import type { BodyShell } from './interaction/shell'
import type { Obstacle } from './obstacle-solve'
import { SUPPORT_STRIDE } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * What a body does to the solid it meets (owner, 2026-12-17): how deep any part of it is inside an obstacle box. Pure; used by the checks of the obstacle moves and by the plans that scale a crouch to a beam.
 * The torso, the neck and the head are read by the points of the body shell (`shellPoints`, the surface of the rings the skin is lofted through); every limb (the arms and the hands of the shell, and the thighs and
 * shanks, which the shell leaves out) as a capsule: a point of its axis is as deep as its radius reaches into the box; and each foot by the rings of its sole (`Skeleton.support`).
 */

/** The box of an obstacle placed so that its front face is at `front` along z; x is centred on 0. */
export type PlacedObstacle = { readonly front: number; readonly obstacle: Obstacle }

const shells = new WeakMap<Skeleton, BodyShell>()
const shellOf = (skeleton: Skeleton): BodyShell => {
  let shell = shells.get(skeleton)
  if (!shell) {
    shell = bodyShellOf(skeleton)
    shells.set(skeleton, shell)
  }
  return shell
}

/** Visits points on the posed torso, neck and head (x, y, z in the body's frame). */
export const shellPointsOf = (skeleton: Skeleton, posed: PosedSkeleton, visit: (x: number, y: number, z: number) => void): void => shellPoints(shellOf(skeleton), posed, visit, 12)

/** The signed distance from (x, y, z) to the box: positive outside, negative inside (the depth to the nearest face). */
export const boxDistance = (placed: PlacedObstacle, x: number, y: number, z: number): number => {
  const { obstacle, front } = placed
  const base = obstacle.base ?? 0
  const qx = Math.abs(x) - obstacle.width / 2
  const qy = Math.abs(y - (base + obstacle.height / 2)) - obstacle.height / 2
  const qz = Math.abs(z - (front + obstacle.depth / 2)) - obstacle.depth / 2
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0))
  return outside > 0 ? outside : Math.max(qx, qy, qz)
}

/** How deep each kind of part of the body is inside the box and under the floor, metres (0: none of it is). */
export type Penetration = { shell: number; arms: number; legs: number; feet: number; floor: number }

const SAMPLES = 7
const LEG_SEGMENTS = [
  ['hipL', 'kneeL', 'thigh'],
  ['hipR', 'kneeR', 'thigh'],
  ['kneeL', 'ankleL', 'shank'],
  ['kneeR', 'ankleR', 'shank'],
] as const

/** Reads a body against a box: made once per skeleton, `measure` allocates nothing. */
export type Probe = {
  measure(posed: PosedSkeleton, placed: PlacedObstacle, out: Penetration): Penetration
  /** The least distance from the soles' points to the box (negative inside): how clear a foot passing over it is. */
  soleGap(posed: PosedSkeleton, placed: PlacedObstacle): number
}

export const createProbe = (skeleton: Skeleton): Probe => {
  const shell = shellOf(skeleton)
  const legs = LEG_SEGMENTS.map(([from, to, part]) => {
    const limb = skeleton.measures.sections[part]
    const round = (c: { readonly breadth: number; readonly depth: number }): number => Math.min(c.breadth, c.depth) / 2
    return { from: skeleton.index.get(from)!, to: skeleton.index.get(to)!, r0: round(limb.proximal), r1: round(limb.distal) }
  })
  const point = new Float64Array(3)
  const half = new Float64Array(3)
  /** Visits the soles: the eight points around each ring of the support (centre and the two half axes, in the joint's frame). */
  const visitSoles = (posed: PosedSkeleton, visit: (x: number, y: number, z: number) => void): void => {
    const { position, orientation } = posed
    const { support } = skeleton
    for (let r = 0; r < support.length; r += SUPPORT_STRIDE) {
      const j = support[r]!
      for (let k = 0; k < 8; k++) {
        const angle = (k / 8) * 2 * Math.PI
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        for (let m = 0; m < 3; m++) half[m] = support[r + 1 + m]! + c * support[r + 4 + m]! + s * support[r + 7 + m]!
        // the joint's rotation of the vector (quaternion at orientation[j])
        const qx = orientation[j * 4]!, qy = orientation[j * 4 + 1]!, qz = orientation[j * 4 + 2]!, qw = orientation[j * 4 + 3]!
        const tx = 2 * (qy * half[2]! - qz * half[1]!)
        const ty = 2 * (qz * half[0]! - qx * half[2]!)
        const tz = 2 * (qx * half[1]! - qy * half[0]!)
        point[0] = position[j * 3]! + half[0]! + qw * tx + qy * tz - qz * ty
        point[1] = position[j * 3 + 1]! + half[1]! + qw * ty + qz * tx - qx * tz
        point[2] = position[j * 3 + 2]! + half[2]! + qw * tz + qx * ty - qy * tx
        visit(point[0]!, point[1]!, point[2]!)
      }
    }
  }
  return {
    measure(posed, placed, out) {
      out.shell = 0
      out.arms = 0
      out.legs = 0
      out.feet = 0
      out.floor = 0
      shellPoints(shell, posed, (x, y, z) => {
        out.shell = Math.max(out.shell, -boxDistance(placed, x, y, z))
        out.floor = Math.max(out.floor, -y)
      }, 12)
      const { position } = posed
      const capsule = (a: number, b: number, r0: number, r1: number, into: 'arms' | 'legs'): void => {
        for (let k = 0; k < SAMPLES; k++) {
          const u = k / (SAMPLES - 1)
          const x = position[a * 3]! + (position[b * 3]! - position[a * 3]!) * u
          const y = position[a * 3 + 1]! + (position[b * 3 + 1]! - position[a * 3 + 1]!) * u
          const z = position[a * 3 + 2]! + (position[b * 3 + 2]! - position[a * 3 + 2]!) * u
          const radius = r0 + (r1 - r0) * u
          out[into] = Math.max(out[into], radius - boxDistance(placed, x, y, z))
        }
      }
      const { capsules } = shell
      for (let c = 0; c < capsules.length; c += 4) capsule(capsules[c]!, capsules[c + 1]!, capsules[c + 2]!, capsules[c + 3]!, 'arms')
      for (const leg of legs) capsule(leg.from, leg.to, leg.r0, leg.r1, 'legs')
      visitSoles(posed, (x, y, z) => {
        out.feet = Math.max(out.feet, -boxDistance(placed, x, y, z))
        out.floor = Math.max(out.floor, -y)
      })
      return out
    },
    soleGap(posed, placed) {
      let gap = Infinity
      visitSoles(posed, (x, y, z) => {
        gap = Math.min(gap, boxDistance(placed, x, y, z))
      })
      return gap
    },
  }
}
