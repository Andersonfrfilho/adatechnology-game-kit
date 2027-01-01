import * as THREE from 'three'

/** Two bodies in a clinch read on the skins they are drawn in: how deep one is in the other, and how far each hand is from the other's skin. */

type Skin = { readonly mesh: THREE.Mesh; readonly part: string }
type Placed = { readonly part: string; readonly points: Float64Array; readonly triangles: Uint32Array; readonly box: THREE.Box3 }
export type PairDepth = { readonly depth: number; readonly what: string }

const skinsOf = (root: THREE.Object3D): Skin[] => {
  const out: Skin[] = []
  root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.name !== 'hair' && mesh.parent?.name !== 'hair' && mesh.geometry.getAttribute('position')) out.push({ mesh, part: mesh.parent!.name })
  })
  return out
}
const at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3(), near = new THREE.Vector3()
const triangle = new THREE.Triangle()
const placedOf = ({ mesh, part }: Skin): Placed => {
  const position = mesh.geometry.getAttribute('position')
  const { index } = mesh.geometry
  const points = new Float64Array(position.count * 3)
  const box = new THREE.Box3()
  for (let v = 0; v < position.count; v++) {
    box.expandByPoint(at.fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld))
    at.toArray(points, v * 3)
  }
  return { part, points, box, triangles: index ? Uint32Array.from(index.array) : Uint32Array.from({ length: position.count }, (_, k) => k) }
}
const isInside = ({ points, triangles }: Placed, p: THREE.Vector3): boolean => {
  let sum = 0
  for (let t = 0; t < triangles.length; t += 3) {
    a.fromArray(points, triangles[t]! * 3).sub(p)
    b.fromArray(points, triangles[t + 1]! * 3).sub(p)
    c.fromArray(points, triangles[t + 2]! * 3).sub(p)
    const la = a.length(), lb = b.length(), lc = c.length()
    sum += Math.atan2(a.dot(cross.crossVectors(b, c)), la * lb * lc + a.dot(b) * lc + b.dot(c) * la + c.dot(a) * lb)
  }
  return Math.abs(sum) > Math.PI
}
const distanceTo = ({ points, triangles }: Placed, p: THREE.Vector3): number => {
  let best = Infinity
  for (let t = 0; t < triangles.length; t += 3) {
    triangle.a.fromArray(points, triangles[t]! * 3)
    triangle.b.fromArray(points, triangles[t + 1]! * 3)
    triangle.c.fromArray(points, triangles[t + 2]! * 3)
    best = Math.min(best, triangle.closestPointToPoint(p, near).distanceToSquared(p))
  }
  return Math.sqrt(best)
}

/** `names`: what the two are called in what is read. */
export const createClinchReader = (roots: readonly [THREE.Object3D, THREE.Object3D], names: readonly [string, string] = ['a', 'b']) => {
  const skins = roots.map(skinsOf) as [Skin[], Skin[]]
  const place = (): [Placed[], Placed[]] => {
    for (const root of roots) root.updateWorldMatrix(true, true)
    return skins.map((of) => of.map(placedOf)) as [Placed[], Placed[]]
  }
  const point = new THREE.Vector3()
  return {
    /** The deepest point of either in the other, metres; `but` leaves out the parts so named, of both. */
    deepest(but?: RegExp): PairDepth {
      const placed = place()
      let out: PairDepth = { depth: 0, what: '-' }
      for (const i of [0, 1] as const) for (const mine of placed[i]) for (const theirs of placed[1 - i]!) {
        if (but?.test(mine.part) || but?.test(theirs.part)) continue
        const { box } = theirs
        if (!box.intersectsBox(mine.box)) continue
        for (let v = 0; v < mine.points.length; v += 3) {
          point.fromArray(mine.points, v)
          // no deeper than the box lets it be: only a point that can beat the deepest is asked
          const most = Math.min(point.x - box.min.x, box.max.x - point.x, point.y - box.min.y, box.max.y - point.y, point.z - box.min.z, box.max.z - point.z)
          if (most <= out.depth || !isInside(theirs, point)) continue
          const depth = distanceTo(theirs, point)
          if (depth > out.depth) out = { depth, what: `${names[i]} ${mine.part} in ${names[1 - i]} ${theirs.part}` }
        }
      }
      return out
    },
    /** From the palm of body `i` (its `side`) to the nearest skin of the other, metres (0: touching or in it). */
    palm(i: 0 | 1, side: 'L' | 'R'): number {
      const placed = place()
      const hand = placed[i].filter(({ part }) => part === `wrist${side}`)
      let best = Infinity
      for (const { points, box } of hand) for (const theirs of placed[1 - i]!) {
        if (!theirs.box.clone().expandByScalar(Math.min(best, 0.3)).intersectsBox(box)) continue
        for (let v = 0; v < points.length; v += 3) best = Math.min(best, isInside(theirs, point.fromArray(points, v)) ? 0 : distanceTo(theirs, point))
      }
      return best
    },
    /** From a point of the world to the nearest skin (and hair) of body `i`, metres; negative inside it. */
    clear(i: 0 | 1, from: THREE.Vector3): number {
      roots[i].updateWorldMatrix(true, true)
      let best = Infinity
      for (const skin of skins[i]) {
        const placed = placedOf(skin)
        if (placed.box.distanceToPoint(from) >= Math.abs(best)) continue
        const distance = distanceTo(placed, point.copy(from))
        if (isInside(placed, point)) return -distance
        best = Math.min(best, distance)
      }
      return best
    },
    /** The joints of body `i` in the world. */
    joints: (i: 0 | 1, ids: readonly string[]): THREE.Vector3[] => {
      roots[i].updateWorldMatrix(true, true)
      return ids.map((id) => roots[i].getObjectByName(id)!.getWorldPosition(new THREE.Vector3()))
    },
  }
}
