import type * as THREE_NS from 'three'
import { sharedGeometry } from './geometry-cache'
import type { ModelKit, Parent } from './kit'

export type Outline = readonly (readonly [number, number])[]

/** A flat plate of `outline`, from `from` to `to` across the gun, with every outline of `holes` cut right through it. */
export const piercedPlate = (kit: ModelKit, parent: Parent, outline: Outline, holes: readonly Outline[], from: number, to: number, material: THREE_NS.Material): THREE_NS.Mesh => {
  const { THREE } = kit
  const geometry = sharedGeometry(kit, ['side', from, to, outline.join(' '), ...holes.map((hole) => hole.join(' '))].join('|'), () => {
    const points = (line: Outline): THREE_NS.Vector2[] => line.map(([x, y]) => new THREE.Vector2(x, y))
    const shape = new THREE.Shape(points(outline))
    for (const hole of holes) shape.holes.push(new THREE.Path(points(hole)))
    const made = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false })
    made.translate(0, 0, from)
    return made
  })
  return kit.torus(parent, geometry as unknown as THREE_NS.TorusGeometry, material, 0, 0, 0)
}

/** A flat side silhouette, sharp edged, from `from` to `to` across the gun; `window` is a rectangle [rear, front, bottom, top] cut right through it (an ejection port). */
export const sidePlate = (kit: ModelKit, parent: Parent, outline: Outline, from: number, to: number, material: THREE_NS.Material, window?: readonly [number, number, number, number]): THREE_NS.Mesh => {
  const [rear, front, bottom, top] = window ?? [0, 0, 0, 0]
  return piercedPlate(kit, parent, outline, window ? [[[rear, bottom], [rear, top], [front, top], [front, bottom]]] : [], from, to, material)
}
