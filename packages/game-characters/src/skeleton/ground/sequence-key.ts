import type { SequenceKey } from '../demo-sequences'
import type { GroundPostureId } from './postures'

/** A key of a ground clip: its own file so the clips and the crawl cycles both read it without importing each other. */
export type GroundSequenceKey = SequenceKey & {
  readonly posture: GroundPostureId
  readonly holdUntil: number
  readonly anchor: Int32Array | null
  readonly anchorAt: readonly [number, number]
  /** An in-between key of a transition (`GROUND_BETWEEN` of them before each posture key), not a posture of its own. */
  readonly between: boolean
  /** The transition into this key is not quasi-static (`GroundClipKey.dynamic`, a roll): the floor checks that read the weight's place do not apply. */
  readonly dynamic: boolean
}
