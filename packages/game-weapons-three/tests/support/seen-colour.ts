import * as THREE from 'three'

/** The colour of what a ray met: its material's, times the colour painted over the face where it has one (the inside of a bore, a cartridge), where the ray met it. */
export const seenColour = (hit: THREE.Intersection): number => {
  const mesh = hit.object as THREE.Mesh
  const material = mesh.material as THREE.MeshStandardMaterial
  const colour = material.color.clone()
  if (!material.vertexColors) return colour.getHex()
  const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
  const painted = mesh.geometry.getAttribute('color') as THREE.BufferAttribute
  const { a, b, c } = hit.face!
  const [at, ab, ac] = [a, b, c].map((vertex) => new THREE.Vector3().fromBufferAttribute(position, vertex))
  const weights = THREE.Triangle.getBarycoord(mesh.worldToLocal(hit.point.clone()), at!, ab!, ac!, new THREE.Vector3())!
  const over = new THREE.Color(0, 0, 0)
  ;[a, b, c].forEach((vertex, i) => {
    const part = new THREE.Color().fromBufferAttribute(painted, vertex).multiplyScalar(weights.getComponent(i))
    over.add(part)
  })
  return colour.multiply(over).getHex()
}
