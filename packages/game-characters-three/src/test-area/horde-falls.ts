import { skeleton as pure } from '@adatechnology/game-characters'

import { hordeGroundClips, hordeSkeletonOf } from '../runtime/mannequin-horde'
import type { HordeLook } from '../runtime/mannequin-horde'
import { animationsFor, solveKeyOf } from '../runtime/player-mannequin'
import { packSolved } from './mannequin-range-falls'

/**
 * The falls, the crawl and the lying of one kind of horde body solved ahead, as text a page carries (`readRangeFalls` reads it, `sharedSolve` answers with it): seconds of a processor for
 * each clip of each kind, always the same answer, that the page would spend behind its loading screen at every opening.
 */
export const solveHordeFalls = (look: HordeLook): string => {
  const skeleton = hordeSkeletonOf(look)
  const animationOf = animationsFor(skeleton)
  const solved: Record<string, unknown> = {}
  for (const clip of new Set(hordeGroundClips())) solved[solveKeyOf(pure.groundKeysKind, { measures: skeleton.measures, clip })] = { clip, keys: (animationOf(clip) as pure.ground.GroundAnimation).keys }
  return packSolved(solved)
}
