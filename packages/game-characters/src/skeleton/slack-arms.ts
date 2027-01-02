import { poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/** Flexion of each finger's joints in a hand nobody holds, degrees: the relaxed cascade, the little finger closed most and the thumb away from the index. */
const CASCADE = [['index', 18, 27, 12], ['middle', 24, 34, 16], ['ring', 30, 41, 20], ['little', 36, 47, 24]] as const
const THUMB = [['thumbCMC', 10], ['thumbMCP', 16], ['thumbIP', 12]] as const
const THUMB_AWAY = 22
/** Degrees a slack elbow hangs bent. Design value, no source. */
export const SLACK_ELBOW = 27

/** Closes the fingers of `pose` at least as far as a slack hand does, `left` and `right` times over (0: as they are; over 1 a claw). A finger already closed further keeps its angle: a grip stays. */
export const slackHands = (skeleton: Skeleton, pose: Float64Array, left: number, right: number): void => {
  for (const [side, amount] of [['L', left * 0.92], ['R', right]] as const) {
    if (amount <= 0) continue
    const flex = (joint: string, angle: number): void => {
      const slot = poseSlot(skeleton, joint + side, 'flexion')
      if (slot >= 0) pose[slot] = Math.max(pose[slot]!, angle * amount)
    }
    for (const [finger, base, middle, tip] of CASCADE) {
      flex(`${finger}MCP`, base)
      flex(`${finger}PIP`, middle)
      flex(`${finger}DIP`, tip)
    }
    for (const [joint, angle] of THUMB) flex(joint, angle)
    const away = poseSlot(skeleton, `thumbCMC${side}`, 'abduction')
    if (away >= 0) pose[away] = THUMB_AWAY
  }
}
/** Bends the elbows of `pose` that are straighter than a slack arm hangs: eased, so an elbow on its way out has no corner in it. */
export const slackElbows = (skeleton: Skeleton, pose: Float64Array): void => {
  for (const joint of ['elbowL', 'elbowR']) {
    const slot = poseSlot(skeleton, joint, 'flexion')
    const angle = Math.max(0, pose[slot]!)
    if (angle < 2 * SLACK_ELBOW) pose[slot] = SLACK_ELBOW + angle ** 2 / (4 * SLACK_ELBOW)
  }
}
