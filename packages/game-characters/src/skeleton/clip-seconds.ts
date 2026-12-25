import { KNOCKOUT_CLIPS } from './falls'
import { GROUND_CLIPS, timeScaleOf } from './ground/clips'
import { bodyMeasuresOf } from './measures'
import type { BodyMeasures } from './measures'

/**
 * How long a ground clip lasts for a body, from its declared keys alone (no posture solved): what a rule that waits for the clip reads (the crowd lets a body go when it has risen), without
 * building a skeleton. The same sum `groundKeysOf` lays the keys at: each key's `after` and `hold`, slowed by `timeScaleOf` the body.
 */
export const groundClipSecondsOf = (id: string, measures: BodyMeasures): number => {
  const def = GROUND_CLIPS.find((clip) => clip.id === id)
  if (!def) throw new RangeError(`no ground clip '${id}'`)
  return def.keys(measures).reduce((seconds, key) => seconds + key.after + (key.hold ?? 0), 0) * timeScaleOf(measures)
}

/** An adult of the reference stature, under the age a floor transfer slows at (`timeScaleOf`). */
const ADULT = { sex: 'male', stature: 1.75, age: 30 } as const

/** The seconds of the longest rise from a knockout (`KNOCKOUT_CLIPS`: from the back or from a side): by then a body knocked down is on its feet, whichever way it fell. */
export const knockoutRiseSecondsOf = (measures: BodyMeasures = bodyMeasuresOf(ADULT)): number => Math.max(...Object.values(KNOCKOUT_CLIPS).map((clips) => groundClipSecondsOf(clips.up, measures)))
