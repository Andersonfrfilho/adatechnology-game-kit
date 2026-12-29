import type { ModelParts, SelectorPosition } from '../models/types'

/** The usual order of a selector, for a model whose gun has no contract to say it. */
const USUAL: readonly SelectorPosition[] = ['safe', 'semi', 'auto']
/** The modes that fire more than one round stand for each other on a gun that has only one of them. */
const SEVERAL: readonly SelectorPosition[] = ['auto', 'burst']

/** The angle about z of the selector for a mode or for safe, radians from the lever as drawn (at semi), by the order its positions really have; null when the model has no such lever, or no position for that mode. */
export const selectorAngle = (parts: ModelParts, mode: string | undefined, safe = false): number | null => {
  if (parts.selectorStep === undefined || !parts.safety) return null
  const positions = parts.selectorPositions ?? USUAL
  const wanted = safe ? 'safe' : mode
  const exact = positions.findIndex((position) => position === wanted)
  const at = exact < 0 && SEVERAL.some((several) => several === wanted) ? positions.findIndex((position) => SEVERAL.includes(position)) : exact
  const drawn = positions.indexOf('semi')
  return at < 0 || drawn < 0 ? null : (at - drawn) * parts.selectorStep
}

/** The modes a lever may have a position for. */
export const SELECTOR_MODES: readonly string[] = ['semi', 'auto', 'burst']
