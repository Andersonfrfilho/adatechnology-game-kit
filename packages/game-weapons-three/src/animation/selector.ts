import type { ModelParts } from '../models/types'

/** The modes a lever of three positions stands at, in steps from semi (`ModelParts.selectorStep`): safe is the step before it. */
const MODE_AT: Readonly<Record<string, number>> = { semi: 0, auto: 1, burst: 1 }
const SAFE_AT = -1

/** The angle about z of the selector for a mode or for safe, radians from the lever as drawn; null when the model has no lever of three positions, or none for that mode. */
export const selectorAngle = (parts: ModelParts, mode: string | undefined, safe = false): number | null => {
  if (parts.selectorStep === undefined || !parts.safety) return null
  const at = safe ? SAFE_AT : MODE_AT[mode ?? '']
  return at === undefined ? null : at * parts.selectorStep
}

/** The modes with a position on the lever. */
export const SELECTOR_MODES: readonly string[] = Object.keys(MODE_AT)
