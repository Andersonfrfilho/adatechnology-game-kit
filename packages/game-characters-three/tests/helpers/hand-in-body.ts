import * as THREE from 'three'

/** How deep a hand drawn is in a body drawn, read off the skins of both (the page's own measure, `aceite-medidas.mjs`). */

type Skin = { readonly mesh: THREE.Mesh; readonly part: string }
const skinsOf = (root: THREE.Object3D): Skin[] => {
  const out: Skin[] = []
  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.geometry.getAttribute('position')) out.push({ mesh, part: mesh.parent!.name })
  })
  return out
}
/** The hand of a side: the palm (it hangs from the wrist) and the fingers. */
const HAND = /^(wrist|thumb|index|middle|ring|little)/
/** The head, the trunk and the legs: what the page counts as the body a blow is thrown at, without its arms. */
const ARMS = /^(clavicle|shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)|^hair$/

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3()
/** Whether the point `at` is inside the skin of triangles `tris`: the solid angle they take of it (a skin open at a seam still answers). */
const isInside = (tris: Float32Array, at: THREE.Vector3): boolean => {
  let sum = 0
  for (let t = 0; t < tris.length; t += 9) {
    a.fromArray(tris, t).sub(at)
    b.fromArray(tris, t + 3).sub(at)
    c.fromArray(tris, t + 6).sub(at)
    const la = a.length(), lb = b.length(), lc = c.length()
    sum += Math.atan2(a.dot(cross.crossVectors(b, c)), la * lb * lc + a.dot(b) * lc + b.dot(c) * la + c.dot(a) * lb)
  }
  return Math.abs(sum) > Math.PI
}
const triangle = new THREE.Triangle(), nearest = new THREE.Vector3()
const distanceTo = (tris: Float32Array, at: THREE.Vector3): number => {
  let best = Infinity
  for (let t = 0; t < tris.length; t += 9) {
    triangle.a.fromArray(tris, t)
    triangle.b.fromArray(tris, t + 3)
    triangle.c.fromArray(tris, t + 6)
    best = Math.min(best, triangle.closestPointToPoint(at, nearest).distanceToSquared(at))
  }
  return Math.sqrt(best)
}

export type HandDepth = { readonly depth: number; readonly part: string }

/** Reads how deep each hand of the body `mine` is in the head, the trunk and the legs of the body `theirs` now, metres, and in which part. */
export const createHandDepth = (mine: THREE.Object3D, theirs: THREE.Object3D): (() => Readonly<Record<'L' | 'R', HandDepth>>) => {
  const hands = skinsOf(mine).filter(({ part }) => HAND.test(part))
  const bodies = skinsOf(theirs).filter(({ part }) => !ARMS.test(part))
  const at = new THREE.Vector3()
  return () => {
    mine.updateWorldMatrix(true, true)
    theirs.updateWorldMatrix(true, true)
    const out = { L: { depth: 0, part: '-' }, R: { depth: 0, part: '-' } }
    const points = hands.map(({ mesh, part }) => {
      const position = mesh.geometry.getAttribute('position')
      return { side: part.slice(-1) as 'L' | 'R', at: Array.from({ length: position.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld)) }
    })
    const reach = new THREE.Box3().setFromPoints(points.flatMap((hand) => hand.at))
    for (const { mesh, part } of bodies) {
      const { index } = mesh.geometry
      const position = mesh.geometry.getAttribute('position')
      const placed = Array.from({ length: position.count }, (_, v) => at.fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld).toArray())
      const box = new THREE.Box3().setFromPoints(placed.map((p) => new THREE.Vector3(...p)))
      if (!box.intersectsBox(reach)) continue
      const tris = Float32Array.from(Array.from({ length: index ? index.count : position.count }, (_, k) => placed[index ? index.getX(k) : k]!).flat())
      for (const hand of points) for (const p of hand.at) {
        if (!box.containsPoint(p)) continue
        // no deeper than the box lets it be: only a point that can beat the deepest is asked
        const most = Math.min(p.x - box.min.x, box.max.x - p.x, p.y - box.min.y, box.max.y - p.y, p.z - box.min.z, box.max.z - p.z)
        if (most <= out[hand.side].depth || !isInside(tris, p)) continue
        const depth = distanceTo(tris, p)
        if (depth > out[hand.side].depth) out[hand.side] = { depth, part }
      }
    }
    return out
  }
}
