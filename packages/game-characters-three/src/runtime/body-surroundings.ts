/**
 * What is round a body, on its feet or down: the walls its limbs would go through and the ground under each part of it. The crowd keeps the middle of a body out of the walls and knows one height of
 * floor for all of it; one that lies is as long as it is tall, and one on its feet has its arms out before it. Its head, its trunk and its limbs are looked at one by one: it is moved off a wall by what is farthest in it, to the side its
 * middle is on, and each part lies on what is under it (a slab at the foot of a wall, a kerb).
 */
import type { skeleton as pure } from '@adatechnology/game-characters'

import { HEAP_DOWN, HEAP_DROOP, HEAP_UP } from './body-heap'
import type { BodyHeap } from './body-heap'

/** A stretch of wall that stands: its rectangle over the floor (metres, the world's) and its height. */
export type StandingBox = { readonly rect: readonly [x0: number, z0: number, x1: number, z1: number]; readonly height: number }
export type SurroundingsOptions = {
  readonly walls?: () => readonly StandingBox[]
  readonly groundAt?: (x: number, z: number) => number
  /** The bodies one may lie on. */
  readonly heap?: BodyHeap
}
type Placed = { x: number; y: number; z: number; yaw: number }

/** The parts looked at and how thick each is round its joint (metres), with the limb it goes with. Design values, about the sections of a body of ordinary build. */
const PARTS = [
  ['pelvis', 0.14, null], ['thoracic', 0.15, null], ['neck', 0.09, null], ['head', 0.13, null],
  ['shoulderL', 0.07, null], ['elbowL', 0.05, 'armL'], ['wristL', 0.05, 'armL'], ['middleMCPL', 0.04, 'armL'], ['shoulderR', 0.07, null], ['elbowR', 0.05, 'armR'], ['wristR', 0.05, 'armR'], ['middleMCPR', 0.04, 'armR'],
  ['hipL', 0.1, null], ['kneeL', 0.07, 'legL'], ['ankleL', 0.08, 'legL'], ['hipR', 0.1, null], ['kneeR', 0.07, 'legR'], ['ankleR', 0.08, 'legR'],
] as const
/** What of the hand and of the foot goes on past its last joint (metres). */
const TIPS: Readonly<Record<string, number>> = { middleMCPL: 0.09, middleMCPR: 0.09, ankleL: 0.1, ankleR: 0.1 }
/** A wall farther than this from the middle of the body is out of its reach (metres). */
const REACH = 1.5
/** The most a body is moved, and how fast: it is pushed off as it falls, and comes back as it gets up (metres, metres a second). */
const MOST = 1.2
const OFF_AT = 2.6
const BACK_AT = 0.9
/** A part this far over the floor hangs over a lower ground and does not go down to it (metres). */
const HANGS = 0.12

export type LimbsOff = { readonly armL: boolean; readonly armR: boolean; readonly legL: boolean; readonly legR: boolean }
type Moved = { x: number; z: number; seen: number }
/** How high over the floor each part of a lying body is drawn for the ones under it, and whether it is still on the way. */
type Borne = { readonly heights: Float32Array; isMoving: boolean; seen: number }

export const createBodySurroundings = ({ walls, groundAt, heap }: SurroundingsOptions) => {
  const slots = new WeakMap<pure.Skeleton, { readonly joints: Int32Array; readonly partOf: Int32Array; readonly rises: Float64Array }>()
  const slotsOf = (skeleton: pure.Skeleton) => {
    const known = slots.get(skeleton)
    if (known) return known
    const joints = Int32Array.from(PARTS, ([name]) => skeleton.index.get(name)!)
    const partOf = new Int32Array(skeleton.count).fill(-1)
    // a joint not looked at goes with the one it hangs from
    for (let joint = 0; joint < skeleton.count; joint++) {
      const own = joints.indexOf(joint)
      const parent = skeleton.parent[joint]!
      partOf[joint] = own >= 0 ? own : parent >= 0 ? partOf[parent]! : 0
      if (partOf[joint]! < 0) partOf[joint] = 0
    }
    const made = { joints, partOf, rises: new Float64Array(PARTS.length) }
    slots.set(skeleton, made)
    return made
  }
  const moved = new Map<number, Moved>()
  const push = { x: 0, z: 0 }
  const borne = new Map<number, Borne>()

  /** What moves a point of thickness `r` at (x, y, z), of a body whose middle is at (ox, oz), out of the wall it is in or through; the farthest of each way is kept in `push`. */
  const pushOut = (box: StandingBox, ox: number, oz: number, x: number, y: number, z: number, r: number): void => {
    if (y - r >= box.height) return
    const [x0, z0, x1, z1] = box.rect
    const isAcrossX = x1 - x0 < z1 - z0
    const [t0, t1, l0, l1] = isAcrossX ? [x0, x1, z0, z1] : [z0, z1, x0, x1]
    const [ot, ol, pt, pl] = isAcrossX ? [ox, oz, x, z] : [oz, ox, z, x]
    const add = (across: number, along: number): void => {
      const [dx, dz] = isAcrossX ? [across, along] : [along, across]
      if (Math.abs(dx) > Math.abs(push.x)) push.x = dx
      if (Math.abs(dz) > Math.abs(push.z)) push.z = dz
    }
    const middle = (t0 + t1) / 2
    // off the end of the wall, in line with it: only its end is in the way
    if (ot > t0 && ot < t1 && (ol < l0 || ol > l1)) {
      if (pt <= t0 - r || pt >= t1 + r || pl <= l0 - r || pl >= l1 + r) return
      add(0, ol < l0 ? l0 - r - pl : l1 + r - pl)
      return
    }
    const side = ot >= middle ? 1 : -1
    const face = side > 0 ? t1 : t0
    const deep = side * (face - pt) + r
    if (deep <= 0 || deep > MOST) return
    // where the way from the middle to the point meets the wall
    const share = Math.abs(pt - ot) < 1e-6 ? 1 : Math.min(1, Math.max(0, (face - ot) / (pt - ot)))
    const meets = ol + (pl - ol) * share
    if (meets < l0 - r || meets > l1 + r) return
    add(side * deep, 0)
  }

  const isOff = (limb: (typeof PARTS)[number][2], off: LimbsOff): boolean => limb !== null && off[limb]

  return {
    /** Adds to `place` what body `id` is moved by to be off the walls. True while that changes. */
    move(id: number, place: Placed): boolean {
      const by = moved.size > 0 ? moved.get(id) : undefined
      if (!by) return false
      place.x += by.x
      place.z += by.z
      return true
    },
    /**
     * Looks at body `id`, in the pose it is drawn in from `from` (its place before `move`), whose middle the crowd has at (x, z), on the side of the wall it is kept to: what it is moved by goes to what takes it off the walls, or back to nothing (`isKept` false: it
     * is held, or on its way over one; `isThrownAt` it: as fast as it is pushed off). The next frame draws it there. True while it is on the way.
     */
    look(id: number, skeleton: pure.Skeleton, pose: pure.MixablePose, from: Placed, x: number, z: number, off: LimbsOff, isKept: boolean, dt: number, frame: number, isThrownAt = false): boolean {
      const known = moved.get(id)
      if (!walls || (!isKept && !known)) return false
      push.x = push.z = 0
      if (isKept) {
        const { joints } = slotsOf(skeleton)
        const [s, c] = [Math.sin(from.yaw), Math.cos(from.yaw)]
        for (const box of walls()) {
          const [x0, z0, x1, z1] = box.rect
          if (x < x0 - REACH || x > x1 + REACH || z < z0 - REACH || z > z1 + REACH) continue
          for (let n = 0; n < joints.length; n++) {
            const [name, r, limb] = PARTS[n]!
            if (isOff(limb, off)) continue
            const at = joints[n]! * 3
            const [px, py, pz] = [pose.position[at]!, pose.position[at + 1]!, pose.position[at + 2]!]
            pushOut(box, x, z, from.x + c * px + s * pz, py, from.z - s * px + c * pz, r + (TIPS[name] ?? 0))
          }
        }
      }
      const by = known ?? { x: 0, z: 0, seen: frame }
      by.seen = frame
      const [dx, dz] = [push.x - by.x, push.z - by.z]
      const left = Math.hypot(dx, dz)
      if (left < 1e-4) {
        if (known && push.x === 0 && push.z === 0) moved.delete(id)
        return false
      }
      const isGoing = Math.hypot(push.x, push.z) > Math.hypot(by.x, by.z)
      const share = Math.min(1, ((isGoing || isThrownAt ? OFF_AT : BACK_AT) * dt) / left)
      by.x += dx * share
      by.z += dz * share
      if (!known) moved.set(id, by)
      return true
    },
    /** `pose`, drawn at `place`, with each part on the ground that is under it: `into` is written only when some of it is on another height than its middle. */
    settle(skeleton: pure.Skeleton, pose: pure.MixablePose, place: Placed, into: pure.MixablePose, copy: (from: pure.MixablePose, to: pure.MixablePose) => void, lies?: { readonly id: number; /** How high `place` is for the ones under it. */ readonly base: number; /** Seconds since the frame before: its parts go up and down no faster than its trunk. */ readonly dt: number; readonly frame: number }): pure.MixablePose {
      if (!groundAt && !(heap && lies)) return pose
      const { joints, partOf, rises } = slotsOf(skeleton)
      const [s, c] = [Math.sin(place.yaw), Math.cos(place.yaw)]
      // it lies off the place it is drawn from: its trunk is where its hips are
      const trunk = joints[0]! * 3
      let isUneven = false
      let part = heap && lies ? borne.get(lies.id) : undefined
      const isNew = !part
      if (heap && lies) {
        if (!part) borne.set(lies.id, (part = { heights: new Float32Array(joints.length), isMoving: false, seen: lies.frame }))
        part.isMoving = false
        part.seen = lies.frame
      }
      for (let n = 0; n < joints.length; n++) {
        const at = joints[n]! * 3
        const [px, py, pz] = [pose.position[at]!, pose.position[at + 1]!, pose.position[at + 2]!]
        const [x, z] = [place.x + c * px + s * pz, place.z - s * px + c * pz]
        // over the ones under it, its limbs hang from its trunk only so far
        const droop = HEAP_DROOP * Math.hypot(px - pose.position[trunk]!, pz - pose.position[trunk + 2]!)
        let under = 0
        if (heap && lies && part) {
          const high = lies.base + Math.min(droop, Math.max(-droop, heap.under(lies.id, x, z) - lies.base))
          const was = isNew ? high : part.heights[n]!
          const now = was + Math.max(-HEAP_DOWN * lies.dt, Math.min(HEAP_UP * lies.dt, high - was))
          part.heights[n] = now
          part.isMoving ||= Math.abs(high - now) > 1e-3
          under = now - lies.base
        }
        const ground = (groundAt ? groundAt(x, z) - (place.y - (lies?.base ?? 0)) : 0) + under
        const over = Math.max(0, py - PARTS[n]![1])
        rises[n] = ground > 0 ? Math.max(0, ground - over) : ground * Math.max(0, 1 - over / HANGS)
        isUneven ||= Math.abs(rises[n]!) > 1e-3
      }
      if (!isUneven) return pose
      if (into !== pose) copy(pose, into)
      for (let joint = 0; joint < skeleton.count; joint++) into.position[joint * 3 + 1] = into.position[joint * 3 + 1]! + rises[partOf[joint]!]!
      return into
    },
    /** True while a part of body `id` has still to go up or down onto the ones under it. */
    isSettling: (id: number): boolean => borne.get(id)?.isMoving === true,
    /** Body `id` lies as it was last drawn: how high its parts are is not forgotten. */
    keep(id: number, frame: number): void {
      const part = borne.get(id)
      if (part) part.seen = frame
    },
    /** Forgets the bodies nobody looked at in the last `kept` frames. */
    sweep(frame: number, kept = 600): void {
      for (const [id, part] of borne) if (frame - part.seen > kept) borne.delete(id)
      for (const [id, by] of moved) if (frame - by.seen > kept) moved.delete(id)
    },
  }
}
