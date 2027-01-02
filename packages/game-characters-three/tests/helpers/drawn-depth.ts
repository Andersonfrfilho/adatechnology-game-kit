import * as THREE from 'three'

/** A skin drawn: its mesh and its triangles, in the mesh's own frame. */
type Skin = { readonly mesh: THREE.Mesh; readonly triangles: readonly THREE.Triangle[]; readonly box: THREE.Box3 }

const skinsOf = (root: THREE.Object3D): Skin[] => {
  const out: Skin[] = []
  const visit = (node: THREE.Object3D): void => {
    if (!node.visible || node.name === 'hair') return
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : null
    if (position) {
      const { index } = mesh.geometry
      const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(k) : k)
      const triangles = Array.from({ length: (index ? index.count : position.count) / 3 }, (_, t) => new THREE.Triangle(at(t * 3), at(t * 3 + 1), at(t * 3 + 2)))
      out.push({ mesh, triangles, box: new THREE.Box3().setFromPoints(triangles.flatMap(({ a, b, c }) => [a, b, c])) })
    }
    node.children.forEach(visit)
  }
  visit(root)
  return out
}

/** Whether `p` is inside a skin: the solid angle its triangles take of it (a skin open at a seam still answers). */
const inside = (triangles: readonly THREE.Triangle[], p: THREE.Vector3): boolean => {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3()
  let sum = 0
  for (const t of triangles) {
    a.subVectors(t.a, p)
    b.subVectors(t.b, p)
    c.subVectors(t.c, p)
    const la = a.length(), lb = b.length(), lc = c.length()
    sum += Math.atan2(a.dot(cross.crossVectors(b, c)), la * lb * lc + a.dot(b) * lc + b.dot(c) * la + c.dot(a) * lb)
  }
  return Math.abs(sum) > Math.PI
}

/** How deep the hand under `wrist` is drawn in the skins under `body`, metres (0: out of them), and the part it is deepest in. The skins as they are now, each point of the hand's own (`aceite-medidas.mjs` reads the page the same). */
export const drawnDepth = (wrist: THREE.Object3D, body: THREE.Object3D): { readonly depth: number; readonly part: string } => {
  wrist.updateWorldMatrix(true, true)
  body.updateWorldMatrix(true, true)
  const theirs = skinsOf(body)
  const point = new THREE.Vector3(), local = new THREE.Vector3(), near = new THREE.Vector3()
  let deepest = { depth: 0, part: '' }
  for (const { triangles, mesh } of skinsOf(wrist)) {
    const points = new Map<string, THREE.Vector3>()
    for (const { a, b, c } of triangles) for (const v of [a, b, c]) points.set(v.toArray().map((n) => n.toFixed(3)).join(), v)
    for (const v of points.values()) {
      point.copy(v).applyMatrix4(mesh.matrixWorld)
      for (const skin of theirs) {
        skin.mesh.worldToLocal(local.copy(point))
        if (!skin.box.containsPoint(local) || !inside(skin.triangles, local)) continue
        let best = Infinity
        for (const t of skin.triangles) best = Math.min(best, t.closestPointToPoint(local, near).distanceTo(local))
        const depth = best * skin.mesh.matrixWorld.getMaxScaleOnAxis()
        if (depth <= deepest.depth) continue
        let part: THREE.Object3D = skin.mesh
        while (part.parent && part.parent !== body && (!part.name || part.name.startsWith('skin:'))) part = part.parent
        deepest = { depth, part: part.name }
      }
    }
  }
  return deepest
}
