import type { Three, THREE_NS } from '../three'

/** Closes one end of a lathed part: a fan over its end ring, turned out of the part (`up`: the top end, looking up; else the bottom end, looking down). */
const capEnd = (THREE: Three, part: THREE_NS.Mesh, up: boolean): THREE_NS.Mesh | null => {
  const position = part.geometry.getAttribute('position')
  let end = up ? -Infinity : Infinity
  for (let i = 0; i < position.count; i++) end = up ? Math.max(end, position.getY(i)) : Math.min(end, position.getY(i))
  const ring: THREE_NS.Vector3[] = []
  const seen = new Set<string>()
  const v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i)
    if (Math.abs(v.y - end) > 1e-6) continue
    const key = `${v.x.toFixed(5)},${v.z.toFixed(5)}`
    if (seen.has(key)) continue
    seen.add(key)
    ring.push(v.clone())
  }
  if (ring.length < 3) return null
  const center = ring.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(ring.length)
  // already closed: the profile ends on the axis
  if (ring.every((point) => point.distanceTo(center) < 1e-6)) return null
  ring.sort((a, b) => Math.atan2(a.z - center.z, a.x - center.x) - Math.atan2(b.z - center.z, b.x - center.x))
  const vertices: number[] = []
  ring.forEach((point, index) => {
    const next = ring[(index + 1) % ring.length]!
    // counter-clockwise seen from outside the part: from above for the top, from below for the bottom
    if (up) vertices.push(center.x, center.y, center.z, next.x, next.y, next.z, point.x, point.y, point.z)
    else vertices.push(center.x, center.y, center.z, point.x, point.y, point.z, next.x, next.y, next.z)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.computeVertexNormals()
  const cap = new THREE.Mesh(geometry, part.material)
  cap.name = up ? 'collar' : 'hem'
  part.add(cap)
  return cap
}

/**
 * Closes the openings of a lathed trunk: the collar at the top, which the neck covers on a whole body, and the hem at the bottom, inside the hips. A view
 * that hides the neck (the first person) or looks under a leaning trunk would otherwise see into it. The caps are fans over the end rings of the trunk's own
 * profile, in its frame and with its material, turned out of it. Answers the caps made (none for a mesh that is not a lathe or has no open end).
 */
export const closeTrunk = (THREE: Three, trunk: THREE_NS.Mesh): THREE_NS.Mesh[] => {
  if (trunk.geometry.type !== 'LatheGeometry') return []
  return [capEnd(THREE, trunk, true), capEnd(THREE, trunk, false)].filter((cap): cap is THREE_NS.Mesh => cap !== null)
}
