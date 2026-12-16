// The water a vessel holds: drawn with the vessel, held by its walls, drained when they are lost.
import type { Bound } from './internal'

/**
 * The water a vessel holds is drawn with the vessel (a mesh of its group, `userData.material` `water`) and goes with it, but it is held by the vessel's walls too
 * (`userData.destructionDrainParts`: the vessel and the pieces round the water): when any of them is lost, or comes off the body the water lies in, it drains. Restoring the
 * part brings it back (`Visuals.restorePart`).
 */
export function drainLiquids(bound: Bound | undefined): void {
  if (!bound) return
  for (const pv of bound.parts.values()) {
    for (const mv of pv.meshes) {
      const held: unknown = mv.mesh.userData?.destructionDrainParts
      if (!Array.isArray(held) || !mv.mesh.visible) continue
      if (held.some((id: unknown) => typeof id === 'string' && (bound.parts.get(id)?.gone ?? 'broken') !== 'none')) mv.mesh.visible = false
    }
  }
}
