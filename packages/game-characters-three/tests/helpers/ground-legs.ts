import { expect } from 'vitest'

import { GROUND_LEGS } from '../fixtures/ground-legs-limits'
import { LYING_BLOWS, LYING_LOOKS, LYING_SIDES, openLyingBench } from './ground-legs-bench'

/**
 * Nothing goes through a body (owner): the player's hips, legs and feet as drawn stay out of who it punches or kicks on the floor, from the key to a second after the contact: the way there, the blow, the body curling up
 * round them and the way back up. From the four sides of the body, at its head, its chest, its belly and its thigh. And who is struck always shows it (owner), whatever the legs leave of it.
 */
const IN_BODY = 0.02
/** The least that what was struck moves about its pelvis, metres: any part of it, and its head, its neck and its shoulders by where it is struck (a leg answers alone). */
const ANSWERS = 0.1
const TRUNK_ANSWERS = { head: 0.04, chest: 0.25, stomach: 0.25, thigh: 0 } as const

/** Every blow at `id` lying, seen in the `camera` person, against its own limits (`GROUND_LEGS`). One body a file: they run in shards of their own. */
export const expectLegsOut = async (id: string, camera: 'first' | 'third'): Promise<void> => {
  const { strike } = await openLyingBench(id, camera)
  const limits = GROUND_LEGS[`${id} ${camera}`]!
  const wrong: string[] = []
  for (const blow of LYING_BLOWS) for (const side of LYING_SIDES) for (const look of LYING_LOOKS) {
    const { hit, start, deepest, contact, foot, answer } = strike(blow, look, side)
    const [deep = IN_BODY, far] = limits[`${blow} ${side} ${look}`]!
    const fails = [
      ...(hit ? [] : ['MISSED']),
      ...(deepest.depth > deep ? [`deeper than ${deep}`] : []),
      ...(foot.far > far ? [`a foot goes farther than ${far} in a frame`] : []),
      ...(answer.any < ANSWERS || answer.trunk < TRUNK_ANSWERS[look] ? ['does not show the blow'] : []),
    ]
    if (fails.length > 0) wrong.push(`${blow} from the ${side} at the ${look}: ${fails.join(', ')} (start ${start.depth.toFixed(3)}, deepest ${deepest.depth.toFixed(3)} ${deepest.part} at ${deepest.frame}/${contact}, foot ${foot.far.toFixed(3)} at ${foot.frame}, answers ${answer.any.toFixed(3)} and ${answer.trunk.toFixed(3)})`)
  }
  expect(wrong).toEqual([])
}
