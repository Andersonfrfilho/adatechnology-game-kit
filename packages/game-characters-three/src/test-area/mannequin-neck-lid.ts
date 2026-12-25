import type { THREE_NS, Three } from '../three'

/**
 * The player's own trunk closed at the neck base, for the first person. The neck is not drawn from its eyes and the trunk's skin ends open there, onto the neck's skin: leaning into a kick the view went down
 * the opening to the dark disc of the spine joint (owner, 2026-12-25). A flat of skin over the last ring, on the trunk's own vertices, so it moves as they do; every other view has the neck over it.
 */
export const createNeckLid = (THREE: Three, trunk: THREE_NS.Mesh): THREE_NS.Mesh => {
  const position = trunk.geometry.getAttribute('position')
  const rings = (trunk.userData.rings as readonly unknown[]).length
  const around = position.count / rings
  // the rings come in the order of their height: the neck base is the last
  const first = position.count - around
  const index: number[] = []
  // zipped from both ends of the ring, so no corner of it gathers the triangles
  for (let low = 0, high = around - 1; high - low >= 2; ) {
    index.push(first + low, first + low + 1, first + high)
    low++
    if (high - low >= 2) index.push(first + low, first + high - 1, first + high--)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  // the trunk's own normals: at the rim the flat is lit as the skin round it
  geometry.setAttribute('normal', trunk.geometry.getAttribute('normal'))
  geometry.setIndex(index)
  const lid = new THREE.Mesh(geometry, trunk.material)
  lid.name = 'cap:neckBase'
  // the bounds of the trunk's vertices change with the pose
  lid.frustumCulled = false
  lid.visible = false
  trunk.add(lid)
  return lid
}
