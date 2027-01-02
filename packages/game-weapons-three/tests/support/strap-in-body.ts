import * as THREE from 'three'

/** The drawn parts of a person a strap may not be in. */
const FLESH = /^(skin:(pelvis|lumbar|thoracic|neck|upperArm)|cranium)/

/** Level ways, a third of a turn apart and off the lines of the lofted columns: a ray meets only the triangles of its own height. */
const WAYS = [0.013, 2.11, 4.19].map((angle) => new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)))
const BIN = 0.01

/** Points of a drawn strap: its corners, the middles of its edges and of its triangles, world. */
export const strapPoints = (strap: THREE.Mesh): THREE.Vector3[] => {
  const position = strap.geometry.getAttribute('position'), index = strap.geometry.index
  const seen = new Map<string, THREE.Vector3>()
  const add = (at: THREE.Vector3): void => void seen.set(`${Math.round(at.x * 125)},${Math.round(at.y * 125)},${Math.round(at.z * 125)}`, at)
  const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const count = index ? index.count : position.count
  for (let i = 0; i < count; i += 3) {
    corner.forEach((at, k) => strap.localToWorld(at.fromBufferAttribute(position, index ? index.getX(i + k) : i + k)))
    const [a, b, c] = corner as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
    for (const at of [a.clone(), b.clone(), c.clone(), a.clone().add(b).multiplyScalar(0.5), b.clone().add(c).multiplyScalar(0.5), c.clone().add(a).multiplyScalar(0.5), a.clone().add(b).add(c).divideScalar(3)]) add(at)
  }
  return [...seen.values()]
}

/** How many of the points are inside the body as it stands, how deep the deepest is (metres) and how many in each part. */
export const pointsInBody = (root: THREE.Object3D, points: readonly THREE.Vector3[], passes?: (at: THREE.Vector3, part: string) => boolean): { count: number; depth: number; parts: Record<string, number> } => {
  root.updateMatrixWorld(true)
  const body: { box: THREE.Box3; name: string; bins: Map<number, THREE.Triangle[]> }[] = []
  root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    // the plate carrier worn over the skin counts as the body: what goes over it lies on it
    if (!mesh.isMesh || !(FLESH.test(mesh.name) || mesh.parent?.name === 'carry:vest')) return
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
    const bins = new Map<number, THREE.Triangle[]>(), box = new THREE.Box3()
    const count = index ? index.count : position.count
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
      box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
      const triangle = new THREE.Triangle(a, b, c)
      for (let bin = Math.floor(Math.min(a.y, b.y, c.y) / BIN); bin <= Math.floor(Math.max(a.y, b.y, c.y) / BIN); bin++) {
        const list = bins.get(bin)
        if (list) list.push(triangle)
        else bins.set(bin, [triangle])
      }
    }
    body.push({ box, name: `${mesh.name}@${mesh.parent!.name}`, bins })
  })
  const ray = new THREE.Ray()
  const reached = new THREE.Vector3()
  let count = 0, depth = 0
  const parts: Record<string, number> = {}
  for (const at of points) {
    let inside = false
    for (const { box, name, bins } of body) {
      if (!box.containsPoint(at) || passes?.(at, name)) continue
      const triangles = bins.get(Math.floor(at.y / BIN)) ?? []
      let odd = 0, nearest = Infinity
      for (const way of WAYS) {
        ray.set(at, way)
        const hits: number[] = []
        for (const { a, b, c } of triangles) if (ray.intersectTriangle(a, b, c, false, reached)) hits.push(reached.distanceTo(at))
        hits.sort((p, q) => p - q)
        if (hits.filter((hit, k) => k === 0 || hit - hits[k - 1]! > 1e-6).length % 2 === 1) odd++
        if (hits.length) nearest = Math.min(nearest, hits[0]!)
      }
      // a millimetre and a half of grazing is the weave on the skin
      if (odd >= 2 && nearest > 0.0015) {
        inside = true
        depth = Math.max(depth, nearest)
        parts[name] = (parts[name] ?? 0) + 1
      }
    }
    if (inside) count++
  }
  return { count, depth, parts }
}
