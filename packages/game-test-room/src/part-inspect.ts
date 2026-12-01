/** What the inspect panel says of the aimed part of an object: its material, status and damage, and the joints that hold it with the tools that undo them. */
import type { ObjectState, PartState } from '@adatechnology/game-contracts'
import { JOINT_DEFAULTS } from '@adatechnology/game-destruction'
import type { resolveStrings } from '@adatechnology/game-destruction'

import type { InspectInfo } from './ui'

type PartInfo = Omit<InspectInfo, 'object' | 'objectId' | 'note' | 'thumbnail' | 'thumbnailCredit' | 'distance' | 'ground'>

export interface PartInspectParams {
  readonly state: ObjectState
  readonly part: PartState
  readonly partId: string
  /** The destruction SDK's names of materials, statuses, joints and tools in the room's language. */
  readonly strings: ReturnType<typeof resolveStrings>
  /** The room's own name of a material, when it has one. */
  materialName(material: string): string | undefined
}

export function partInspectOf({ state, part, partId, strings, materialName }: PartInspectParams): PartInfo {
  const joints = state.joints
    .filter((j) => j.a === partId || j.b === partId)
    .map((j) => ({
      id: j.id,
      kind: strings.jointKinds[j.kind] ?? j.kind,
      tools: JOINT_DEFAULTS[j.kind].tools.map((k) => strings.toolKinds[k] ?? k),
      open: j.open,
      progress: j.progress,
    }))
  const structural = part as unknown as { load?: number; stress?: number }
  return {
    part: partId,
    material: materialName(part.material) ?? strings.materialNames[part.material] ?? part.material,
    status: strings.partStatus[part.status] ?? part.status,
    hp: part.hp,
    maxHp: part.maxHp,
    temperature: part.temperature,
    burning: part.burning,
    char: part.char,
    melt: part.melt,
    liters: part.liters,
    dents: part.dents.length,
    holes: part.holes.length,
    cracks: part.cracks.length,
    mass: part.mass,
    load: structural.load,
    stress: structural.stress,
    joints,
  }
}
