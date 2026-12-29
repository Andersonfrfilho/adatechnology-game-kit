import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The player's body over a low wall (`pure.obstacleMoveOf`, the kit's vault: the hands planted on the top, the legs folded up between them, the landing): the room asks whether the body can cross the wall in front of it
 * and carries the body's place by `along`; the body plays the move at the time the room says (`RoomAvatarState.vault`). Null for a wall this body cannot vault: the room then climbs it as any edge.
 */
export type AvatarVault = {
  /** How far ahead of the body's place the face of the wall is when the move begins, metres. */
  readonly front: number
  /** The seconds of the move played, from a body standing `ahead` metres from the face: from where its approach has brought it that near, to where it is up again on the other side. */
  span(ahead: number): { readonly from: number; readonly to: number }
  /** How far the body's place has gone at `time` of the move, metres. */
  along(time: number): number
  /** The body at `time` over its place: its height is in the pose. */
  sample(time: number, pose: Float64Array): void
}

/** The arm of a hand that holds something: it keeps it to the chest, and the other alone bears on the wall. Design values, no source. */
const TUCKED = { 'shoulder.flexion': 42, 'shoulder.abduction': 10, 'shoulder.internalRotation': 36, 'elbow.flexion': 118, 'forearm.pronation': 0, 'wrist.flexion': 0, 'wrist.radialDeviation': 0 } as const
/** The arm of `side` in `pose` goes over to that by `share` (0..1). */
export const tuckArm = (skeleton: pure.Skeleton, pose: Float64Array, side: 'L' | 'R', share: number): void => {
  for (const [name, angle] of Object.entries(TUCKED)) {
    const [joint, axis] = name.split('.') as [string, string]
    const slot = pure.poseSlot(skeleton, joint + side, axis)
    if (slot >= 0) pose[slot] = pose[slot]! + (angle - pose[slot]!) * share
  }
}

/** Heights and depths are taken to this, metres: a wall a centimetre off is the same wall (a move takes half a second to solve). */
const STEP = 0.05
const snapped = (size: number): number => Math.ceil(size / STEP - 0.2) * STEP
/** The latest the move may begin: the feet are together at the wall, the hands not on it yet; and how near its standing height the body is when the move gives it back to the walk (metres). */
const FEET_SET = 'hands planted'
const UP = 0.06
/** Seconds from the feet together to the hands on the top that are kept however near the wall the body stands. */
const REACH = 0.28

export const createAvatarVaults = (skeleton: pure.Skeleton): ((wall: { readonly height: number; readonly depth: number }) => AvatarVault | null) => {
  const known = new Map<string, AvatarVault | null>()
  const make = (height: number, depth: number): AvatarVault | null => {
    const move = pure.obstacleMoveOf(skeleton, 'vault', { height, depth, width: 1.2 })
    if (!move.verdict.ok || !move.plan) return null
    const compiled = pure.compileSequence(skeleton, pure.obstacleSequenceOf(skeleton, move))
    const pose = pure.createPose(skeleton)
    const at = (time: number): Float64Array => {
      pure.samplePose(compiled, Math.min(move.duration - 1e-6, Math.max(0, time)), pose)
      return pose
    }
    const planted = move.plan.labels.find(([, label]) => label === FEET_SET)?.[0] ?? 0
    const latest = Math.max(0, planted - REACH)
    let up = move.duration
    while (up > planted + 1 && at(up - 0.02)[1]! > -UP) up -= 0.02
    return {
      front: move.front,
      span(ahead) {
        let from = 0
        while (from < latest && move.front - at(from)[2]! > ahead) from += 0.02
        return { from, to: up }
      },
      along: (time) => at(time)[2]!,
      sample(time, out) {
        out.set(at(time))
        out[2] = 0
      },
    }
  }
  return ({ height, depth }) => {
    const [h, d] = [snapped(height), snapped(depth)]
    const id = `${h.toFixed(2)}:${d.toFixed(2)}`
    if (!known.has(id)) known.set(id, make(h, d))
    return known.get(id)!
  }
}
