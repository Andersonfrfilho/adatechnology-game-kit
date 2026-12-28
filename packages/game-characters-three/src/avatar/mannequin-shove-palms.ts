import { skeleton as pure } from '@adatechnology/game-characters'
import type * as THREE from 'three'

/** The palms of a shove (`shove_two_hands`): who they go to, and the place of the second one on the skin of that body. */

/** Where a body stands and where it is turned to (world). */
export type Frame = { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }

/** The shares of its way from the first palm the other one is tried at, and how far before and past its place the skin is looked for, and by which step (metres). */
const BESIDE_WIDTHS: readonly number[] = [1, 0.75, 0.5]
const BESIDE_ALONG = 0.25
const BESIDE_STEP = 0.005

export const toWorld = (frame: Frame, p: ArrayLike<number>, out: Float64Array): void => {
  const c = Math.cos(frame.yaw)
  const s = Math.sin(frame.yaw)
  const x = p[0]!
  const y = p[1]!
  const z = p[2]!
  out[0] = frame.x + x * c + z * s
  out[1] = frame.y + y
  out[2] = frame.z - x * s + z * c
}
export const toFrame = (frame: Frame, p: ArrayLike<number>, out: Float64Array): void => {
  const c = Math.cos(frame.yaw)
  const s = Math.sin(frame.yaw)
  const dx = p[0]! - frame.x
  const dz = p[2]! - frame.z
  const y = p[1]! - frame.y
  out[0] = dx * c - dz * s
  out[1] = y
  out[2] = dx * s + dz * c
}

/** The nearest over the floor to `at` (world) of the first `count` bodies; null with none. */
export const nearestOf = (bodies: readonly pure.ClearanceBody[], count: number, at: ArrayLike<number>): pure.ClearanceBody | null => {
  let found: pure.ClearanceBody | null = null
  let nearest = Infinity
  for (let k = 0; k < count; k++) {
    const body = bodies[k]!
    const far = Math.hypot(body.x - at[0]!, body.z - at[2]!)
    if (far < nearest) [nearest, found] = [far, body]
  }
  return found
}

const boneOf = (skeleton: pure.Skeleton, id: string): number => Math.hypot(...skeleton.offset.subarray(skeleton.index.get(id)! * 3, skeleton.index.get(id)! * 3 + 3))
/** The arm of `side` held straight, from its shoulder to its middle knuckle, metres. */
export const armLengthOf = (skeleton: pure.Skeleton, side: pure.Side): number => boneOf(skeleton, `elbow${side}`) + boneOf(skeleton, `wrist${side}`) + boneOf(skeleton, `middleMCP${side}`)
/** The same with the palm down on something: the elbow straight, the hand bent back as far as the wrist goes. */
export const palmReachOf = (skeleton: pure.Skeleton, side: pure.Side): number => {
  const wrist = skeleton.index.get(`wrist${side}`)!
  const back = (skeleton.min[wrist * 3 + pure.poseSlot(skeleton, `wrist${side}`, 'flexion') - skeleton.slot[wrist]!]! * Math.PI) / 180
  const hand = boneOf(skeleton, `middleMCP${side}`)
  return Math.hypot(armLengthOf(skeleton, side) - hand + hand * Math.cos(back), hand * Math.sin(back))
}

type Pusher = { readonly skeleton: pure.Skeleton; readonly drawn: pure.PosedSkeleton; readonly root: THREE.Object3D }
type Pushed = { readonly skeleton: pure.Skeleton; readonly shell: pure.interaction.BodyShell; readonly posed: pure.PosedSkeleton; frame(): Frame }

/** The other palm of a shove of `me` whose first one goes to `point`: its place (world) brought onto the skin of the trunk of `them` along the way from the player's chest, `goal` as it is where there is none. */
export const besideOf = (me: Pusher, them: Pushed, point: (out: Float64Array) => boolean): ((goal: Float64Array) => void) => {
  const skin = pure.interaction.strikeSkinOf(me.skeleton)
  const thorax = me.skeleton.index.get('thoracic')! * 3
  const [first, from, at, tried, local] = [new Float64Array(3), new Float64Array(3), new Float64Array(3), new Float64Array(3), new Float64Array(3)]
  return (goal) => {
    const { x, y, z } = me.root.position
    toWorld({ x, y, z, yaw: me.root.rotation.y }, me.drawn.position.subarray(thorax, thorax + 3), from)
    if (!point(first)) return
    const frame = them.frame()
    // off the side of a narrow trunk, it goes nearer the first
    for (const wide of BESIDE_WIDTHS) {
      for (let c = 0; c < 3; c++) at[c] = first[c]! + (goal[c]! - first[c]!) * wide
      const far = Math.hypot(at[0]! - from[0]!, at[1]! - from[1]!, at[2]! - from[2]!) || 1
      for (let go = -BESIDE_ALONG; go <= BESIDE_ALONG; go += BESIDE_STEP) {
        for (let c = 0; c < 3; c++) tried[c] = at[c]! + ((at[c]! - from[c]!) / far) * go
        toFrame(frame, tried, local)
        if (pure.interaction.depthIn(them.shell, them.posed, local[0]!, local[1]!, local[2]!, { torso: true }, skin) <= 0) continue
        goal.set(tried)
        return
      }
    }
  }
}
