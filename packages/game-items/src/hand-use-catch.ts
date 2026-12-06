/**
 * How full the hands are in a use that catches water in them (`drink_cupped_hands`: the cupped hands under a running tap, then to the mouth): the hands fill while they
 * stay under the stream (from one `reach` key to the next), hold the handful on the way up, and empty as it is drunk (from a `swallow` key to the key after it). The body
 * draws that much water on its palms (`HandTargets.water`), in both views.
 */
import type { HandUseDef } from './hand-use'

/** How full the hands of `def` are at `time` (seconds from the use's start), 0 (none) to 1 (a full handful); 0 all along for a use that never drinks what it catches. */
export const handUseCatchAt = (def: Pick<HandUseDef, 'keys'>, time: number): number => {
  // hands under a stream that never go to the mouth (dishes washed, a cup filled) only wet themselves: nothing is carried in them
  if (!def.keys.some((key) => key.action === 'swallow')) return 0
  const keys = [...def.keys].sort((a, b) => a.t - b.t)
  let level = 0
  for (let index = 0; index + 1 < keys.length; index++) {
    const from = keys[index]!
    const to = keys[index + 1]!
    if (from.t > time) break
    const share = to.t > from.t ? Math.min(1, Math.max(0, (time - from.t) / (to.t - from.t))) : 1
    if (from.reach && to.reach) level = Math.max(level, share)
    else if (from.action === 'swallow') level *= 1 - share
  }
  return level
}
