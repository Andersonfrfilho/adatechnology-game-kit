import { applySlabPanels, resolveSlabPanels } from '@adatechnology/game-floorplan-structure'
import type { PlanStructure, StructurePart } from '@adatechnology/game-floorplan-structure'

const builtCache = new WeakMap<PlanStructure, readonly StructurePart[]>()

/** The parts of the house as they are built: its slabs cut in panels, as thick as they are cast, on their beams. */
export function builtPartsOf(rawStructure: PlanStructure): readonly StructurePart[] {
  const cached = builtCache.get(rawStructure)
  if (cached) return cached
  const resolved = resolveSlabPanels(true)
  const slabOptions = resolved && rawStructure.levels.length <= resolved.maxStoreys ? resolved : undefined
  const slabbed = slabOptions ? applySlabPanels({ parts: rawStructure.parts, supports: rawStructure.supports }, rawStructure, slabOptions) : rawStructure
  builtCache.set(rawStructure, slabbed.parts)
  return slabbed.parts
}
