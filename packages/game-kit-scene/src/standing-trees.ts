import type * as THREE_NS from 'three'

import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { extractPlant, plantDestructibleSpec } from '@adatechnology/game-vegetation'
import type { Lot } from '@adatechnology/game-vegetation'
import { bindPlantParts, createVegetationMaterials, separatePlantFromLot } from '@adatechnology/game-vegetation/three'
import type { StreetTrees } from '@adatechnology/game-urban-three'

type Three = typeof THREE_NS

/** What standing trees need of a world: the destruction world and the renderer that draws what breaks (a `KitWorld`, or a page's own). */
export type TreeWorldHost = {
  readonly destruction: {
    readonly world: KitWorld['destruction']['world']
    readonly renderer: Pick<KitWorld['destruction']['renderer'], 'bind' | 'release'>
  }
}

export type StandTreesParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  /** The trees as drawn (`createStreetTrees`): the merged lot and its object. */
  readonly trees: StreetTrees
  /** Object ids are `<idPrefix>:<index>`. */
  readonly idPrefix: string
}

export type StandingTrees = {
  /** The trunk of each tree still standing: centre, radius and height in the world, what a walk stops at. */
  trunks(): readonly { readonly id: string; readonly x: number; readonly z: number; readonly radius: number; readonly height: number }[]
  dispose(): void
}

/**
 * Trees that stand in the world: each plant of the merged lot is a destructible of its own (`plantDestructibleSpec` of the very plant the lot drew), so shots, blasts and debris stop
 * on it. The merged drawing stays until something first touches a tree; from then on its separable object is drawn, with its damage.
 */
export function standTrees(world: TreeWorldHost, { THREE, scene, trees, idPrefix }: StandTreesParams): StandingTrees {
  const lot = trees.lot as Lot | undefined
  const merged = trees.root
  if (!lot || !merged) return { trunks: () => [], dispose: () => undefined }
  const { world: destruction, renderer } = world.destruction
  const materials = createVegetationMaterials(THREE as never)
  const waiting = new Map<string, number>()
  const shown: THREE_NS.Object3D[] = []
  const stood = lot.pieceTable.map((entry) => {
    const id = `${idPrefix}:${entry.plantIndex}`
    const { plant } = extractPlant(lot, entry.plantIndex)
    const spec = plantDestructibleSpec(plant, { name: entry.species })
    destruction.add(spec, { id, position: [entry.x, 0, entry.z], rotation: [0, Math.sin(entry.ry / 2), 0, Math.cos(entry.ry / 2)] })
    waiting.set(id, entry.plantIndex)
    const collider = lot.colliders.find((candidate) => candidate.x === entry.x && candidate.z === entry.z)
    return { id, collider }
  })
  const stop = destruction.on('*', (event) => {
    const index = waiting.get(event.object)
    if (index === undefined) return
    waiting.delete(event.object)
    const object = separatePlantFromLot(THREE as never, lot, merged as never, index, materials) as unknown as THREE_NS.Object3D
    bindPlantParts(object as never)
    scene.add(object)
    shown.push(object)
    renderer.bind(event.object, object)
  })
  return {
    trunks: () => stood.flatMap(({ id, collider }) => (collider && destruction.has(id) ? [{ id, x: collider.x, z: collider.z, radius: collider.r, height: collider.h }] : [])),
    dispose() {
      stop()
      for (const { id } of stood) {
        renderer.release(id)
        if (destruction.has(id)) destruction.remove(id)
      }
      discardObject3D(shown)
      materials.dispose()
    },
  }
}
