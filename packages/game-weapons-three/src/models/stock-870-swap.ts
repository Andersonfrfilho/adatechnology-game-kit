import type * as THREE_NS from 'three'
import type { RifleContext } from './rifle-context'
import { drawStock870, finishMaterials870, stockSwivel870 } from './stock-870'
import type { StockStyle, SwappableStock } from './types'

/** The 870's other stocks: the factory's meshes to hide, how to draw another and how to give the forend its finish. Call after the forend is built (`parts.pump`). */
export function swappableStock870(context: RifleContext, factory: StockStyle, meshes: readonly THREE_NS.Object3D[]): SwappableStock {
  const { kit, parts } = context
  const refinish = (finish: StockStyle['finish']): (() => void) => {
    const { body, groove } = finishMaterials870(kit, finish)
    // the forend's own block first, then its grooves (`buildFittings`)
    const pieces = (parts.pump?.children ?? []) as THREE_NS.Mesh[]
    const before = pieces.map((mesh) => mesh.material)
    pieces.forEach((mesh, i) => (mesh.material = i === 0 ? body : groove))
    return () => pieces.forEach((mesh, i) => (mesh.material = before[i]!))
  }
  refinish(factory.finish)
  return {
    factory,
    meshes,
    refinish,
    draw(parent, style) {
      const scratch = { family: parts.family, glow: parts.glow }
      const { grip, hold } = drawStock870({ ...context, parts: scratch }, parent, style)
      return { grip, hold, swivel: stockSwivel870(style, context.receiverStart) }
    },
  }
}
