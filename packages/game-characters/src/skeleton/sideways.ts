import { BUMP_RULES } from './bump'
import type { BumpRules } from './bump'

/** How far the chest turns at the most (degrees about the spine, `turn` by default): CHOSEN, with the slant of a body stepping aside (about 35 to 55 degrees) the chest comes square to the way. */
export const SIDEWAYS_TURN = 50

/**
 * A body slipping through a gap with its shoulder turned (owner, 2026-12-22: "virar o ombro para passar"): the chest turns about the spine so the body goes through the gap as thick as its chest,
 * not as wide as its shoulders. `side` +1 turns the front to the left (it slips to its left), -1 to the right; `weight` 0 to 1 blends it in and out, `turn` (degrees) is how far at the full weight. The turn is split as the shoulder bump's chest
 * (`BumpRules.lumbarMax`, `thoracicMax`, the rest in the pelvis): degrees by `joint.axis`, laid over the walk.
 */
export const sidewaysAnglesOf = (side: 1 | -1, weight: number, turn = SIDEWAYS_TURN, rules: BumpRules = BUMP_RULES): Record<string, number> => {
  const total = turn * Math.max(0, Math.min(1, weight))
  const lumbar = Math.min(rules.lumbarMax, total * 0.2)
  const thoracic = Math.min(rules.thoracicMax, total - lumbar)
  return { 'lumbar.twist': side * lumbar, 'thoracic.twist': side * thoracic, 'pelvis.twist': side * (total - lumbar - thoracic) }
}
