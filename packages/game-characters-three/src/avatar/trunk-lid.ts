/**
 * The top of the trunk's skin is open: the neck closes it, and seen from its own eyes the neck is not drawn (`HEAD_NODES`), so looking well down the eye went into the chest through the
 * hole. A lid closes that opening for the first person only; it is made the first time it is asked for, and never drawn from outside.
 */
import type * as THREE_NS from 'three'

import type { Three } from '../three'

export type TrunkLid = {
  /** Drawn while the body is seen from its own eyes. */
  set(on: boolean): void
  dispose(): void
}

/** A fan over the upper open edge of `skin`, from one of its vertices; drawn from both sides, for the edge is not convex all round and some triangles of the fan fold over. */
const lidOf = (THREE: Three, skin: THREE_NS.Mesh): THREE_NS.Mesh => {
  const source = skin.geometry
  const position = source.getAttribute('position') as THREE_NS.BufferAttribute
  const order = source.getIndex()
  const keyOf = (i: number): string => `${position.getX(i).toFixed(5)},${position.getY(i).toFixed(5)},${position.getZ(i).toFixed(5)}`
  const edges = new Map<string, [number, number]>()
  const count = order?.count ?? position.count
  for (let i = 0; i + 2 < count; i += 3) {
    const corners = [0, 1, 2].map((k) => (order ? order.getX(i + k) : i + k))
    for (let k = 0; k < 3; k++) {
      const a = corners[k]!, b = corners[(k + 1) % 3]!
      const from = keyOf(a), to = keyOf(b)
      // two vertices of a seam at one place make no edge; an edge walked both ways is inside the surface
      if (from === to || edges.delete(`${to}|${from}`)) continue
      edges.set(`${from}|${to}`, [a, b])
    }
  }
  source.computeBoundingBox()
  const middle = (source.boundingBox!.min.y + source.boundingBox!.max.y) / 2
  const top = [...edges.values()].filter(([a, b]) => position.getY(a) > middle && position.getY(b) > middle)
  // the skin's own vertices, so the lid follows whatever moves them (the jaw takes the front of the top down with it)
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
  const hub = top[0]![0]
  geometry.setIndex(top.flatMap(([a, b]) => (a === hub || b === hub ? [] : [b, a, hub])))
  const material = (skin.material as THREE_NS.Material).clone()
  material.side = THREE.DoubleSide
  const lid = new THREE.Mesh(geometry, material)
  lid.name = 'first-person:trunk-lid'
  return lid
}

export const createTrunkLid = (THREE: Three, body: THREE_NS.Object3D): TrunkLid => {
  let lid: THREE_NS.Mesh | null = null
  return {
    set(on) {
      const skin = !lid && on ? (body.getObjectByName('skin:thoracic') as THREE_NS.Mesh | undefined) : undefined
      if (skin) {
        lid = lidOf(THREE, skin)
        skin.add(lid)
      }
      if (lid) lid.visible = on
    },
    dispose() {
      lid?.geometry.dispose()
      ;(lid?.material as THREE_NS.Material | undefined)?.dispose()
    },
  }
}
