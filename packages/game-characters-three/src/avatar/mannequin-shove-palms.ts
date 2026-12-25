import { skeleton as pure } from '@adatechnology/game-characters'
import type * as THREE from 'three'

/** The palms of a shove (`shove_two_hands`): who they go to, and the place of the second one on the skin of that body. */

/** Where a body stands and where it is turned to (world). */
export type Frame = { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }

/** The shares of its way from the first palm the other one is tried at, and how far before and past its place the skin is looked for, and by which step (metres). */
const BESIDE_WIDTHS: readonly number[] = [1, 0.75, 0.5]
const BESIDE_ALONG = 0.25
const BESIDE_STEP = 0.005
/** On a body on the floor: how much nearer to the player than the first palm the other one is tried at (metres), the parts of the trunk it is taken to when nothing beside the first is in its reach (not the pelvis: the player's own knee is in the way there), and the step its way from the shoulder is looked along. */
const LYING_NEARER: readonly number[] = [0, 0.08, 0.16]
const LYING_PARTS = ['thoracic', 'lumbar'] as const
const LYING_STEP = 0.01
/** From where on the way from the shoulder is looked along, how near the shoulder the arm still lays its palm on something, and where the knuckles rest when the hand gets to no part of that body: by the player's own knee, off its outer side, under it and in front of it (metres). Over
 * the knee the arm folds so tight that the hand goes down through the face bent over it. */
const LYING_FROM = 0.15
const LYING_NEAREST = 0.4
const BY_KNEE: readonly number[] = [0.11, -0.1, 0.08]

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

/**
 * The same with `them` on the floor (`side`: the hand of the other palm): on the skin the arm meets on its way from its own shoulder, no farther than it reaches, at the first of the places beside the first
 * palm and then of the parts of the trunk that has any. The place found is kept while it is there; with none the hand rests by the player's own knee, never held out
 * over them. Once the shove `landed` it takes no other place (it would be left halfway): off the skin, as the trunk gives, it goes with the first palm.
 */
export const besideLyingOf = (me: Pusher, them: Pushed, point: (out: Float64Array) => boolean, side: pure.Side, landed: () => boolean): ((goal: Float64Array) => void) => {
  const skin = pure.interaction.strikeSkinOf(me.skeleton)
  const shoulder = me.skeleton.index.get(`shoulder${side}`)! * 3
  const knee = me.skeleton.index.get(`knee${side}`)! * 3
  const reach = palmReachOf(me.skeleton, side)
  const [first, from, at, tried, local] = [new Float64Array(3), new Float64Array(3), new Float64Array(3), new Float64Array(3), new Float64Array(3)]
  const beside = LYING_NEARER.flatMap((nearer) => BESIDE_WIDTHS.map((wide) => ({ nearer, wide })))
  const parts = LYING_PARTS.map((id) => them.skeleton.index.get(id)! * 3)
  const places = beside.length + parts.length
  const held = new Float64Array(3)
  let kept = 0
  let rests = true
  return (goal) => {
    const { x, y, z } = me.root.position
    const mine: Frame = { x, y, z, yaw: me.root.rotation.y }
    toWorld(mine, me.drawn.position.subarray(shoulder, shoulder + 3), from)
    if (!point(first)) return
    const frame = them.frame()
    const flat = Math.hypot(from[0]! - first[0]!, from[2]! - first[2]!) || 1
    const done = landed()
    const tries = done ? (rests ? 0 : 1) : places
    for (let k = 0; k < tries; k++) {
      const place = (kept + k) % places
      const { nearer, wide } = beside[place] ?? { nearer: 0, wide: 0 }
      if (place < beside.length) {
        for (let c = 0; c < 3; c++) at[c] = first[c]! + (goal[c]! - first[c]!) * wide + (c === 1 ? 0 : ((from[c]! - first[c]!) / flat) * nearer)
      } else {
        const part = parts[place - beside.length]!
        toWorld(frame, them.posed.position.subarray(part, part + 3), at)
      }
      const far = Math.hypot(at[0]! - from[0]!, at[1]! - from[1]!, at[2]! - from[2]!) || 1
      for (let go = LYING_FROM; go <= reach; go += LYING_STEP) {
        for (let c = 0; c < 3; c++) tried[c] = from[c]! + ((at[c]! - from[c]!) / far) * go
        toFrame(frame, tried, local)
        if (pure.interaction.depthIn(them.shell, them.posed, local[0]!, local[1]!, local[2]!, { torso: true }, skin) <= 0) continue
        if (go < LYING_NEAREST) break
        kept = place
        rests = false
        for (let c = 0; c < 3; c++) held[c] = tried[c]! - first[c]!
        goal.set(tried)
        return
      }
    }
    if (done && !rests) {
      for (let c = 0; c < 3; c++) goal[c] = first[c]! + held[c]!
      return
    }
    rests = true
    // (in the body's frame its left is +x)
    for (let c = 0; c < 3; c++) local[c] = me.drawn.position[knee + c]! + BY_KNEE[c]! * (c === 0 && side === 'R' ? -1 : 1)
    toWorld(mine, local, goal)
  }
}
