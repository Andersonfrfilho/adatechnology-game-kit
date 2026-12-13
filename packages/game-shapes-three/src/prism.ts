import type * as THREE_NS from 'three'

import type { Three } from './geometry'
import { shapeGeometries } from './namespace'

/** A slab with a convex outline (`PartShape` `prism` of game-contracts): [x, z] points about its centre, `height` thick along y. */
export interface PrismOutline {
  readonly outline: ReadonlyArray<readonly [number, number]>
  readonly height: number
}

/**
 * The geometry of a prism part as the destruction world holds it: its outline in x-z, from -height/2 to height/2 along y. Made by game-shapes' extrusion
 * (bit-identical to three's), turned from three's x-y outline and +z depth onto the part's own axes.
 */
export function prismGeometry(THREE: Three, prism: PrismOutline): THREE_NS.BufferGeometry {
  const G = shapeGeometries(THREE)
  // the outline (x, z) drawn in x-y and extruded down +z; a quarter turn about x takes y to -z and z to y, so its points come back to (x, z) and its depth to -y
  const outline = new THREE.Shape(prism.outline.map(([x, z]) => new THREE.Vector2(x, z)))
  return new G.ExtrudeGeometry(outline, { depth: prism.height, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, prism.height / 2, 0)
}
