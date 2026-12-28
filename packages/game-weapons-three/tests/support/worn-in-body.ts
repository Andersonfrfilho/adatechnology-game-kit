import * as THREE from 'three'

/** The drawn parts of a person nothing worn may be in. The hands and the feet are left out: a hand closes on what it takes. */
const FLESH = /^(skin:(pelvis|lumbar|thoracic|neck|upperArm|forearm|thigh|calf|shank|shin|lowerLeg)|cranium)/
/** Two samples of a worn piece are no closer than this, metres. */
const SPACING = 0.012
/** The side of a cell the triangles of the body are sorted in, metres. */
const CELL = 0.03
/** A millimetre and a half of grazing is the weave on the skin. */
const GRAZE = 0.0015

export interface WornPiece {
  readonly name: string
  readonly meshes: readonly THREE.Mesh[]
}
export interface Sunk {
  /** Metres from the deepest point to the nearest skin of the part it is in. */
  readonly depth: number
  readonly part: string
  readonly count: number
  readonly at: THREE.Vector3
}

/** Corners, edges and faces of a mesh, its own frame, thinned to `SPACING`; read again each time for a band whose corners move. */
const samplesOf = (mesh: THREE.Mesh, into: Map<string, THREE.Vector3>): void => {
  const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
  const count = index ? index.count : position.count
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  for (let i = 0; i < count; i += 3) {
    corners.forEach((corner, k) => mesh.localToWorld(corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k)))
    const [a, b, c] = corners
    const steps = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / SPACING))
    for (let u = 0; u <= steps; u++) for (let v = 0; u + v <= steps; v++) {
      const at = new THREE.Vector3().addScaledVector(a, u / steps).addScaledVector(b, v / steps).addScaledVector(c, 1 - (u + v) / steps)
      const key = `${Math.round(at.x / SPACING)},${Math.round(at.y / SPACING)},${Math.round(at.z / SPACING)}`
      if (!into.has(key)) into.set(key, at)
    }
  }
}

interface Part { readonly name: string; readonly box: THREE.Box3; readonly columns: Map<number, THREE.Triangle[]>; readonly triangles: readonly THREE.Triangle[] }
const cellOf = (x: number, z: number): number => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)

/** The skin of the body as it is drawn now, in upright columns of cells. */
const skinOf = (root: THREE.Object3D, near: THREE.Box3): Part[] => {
  const parts: Part[] = []
  root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !FLESH.test(mesh.name)) return
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
    const at = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
    const box = new THREE.Box3().setFromPoints(at)
    if (!box.intersectsBox(near)) return
    const columns = new Map<number, THREE.Triangle[]>(), triangles: THREE.Triangle[] = []
    const count = index ? index.count : position.count
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at[index ? index.getX(i + k) : i + k]!) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
      const triangle = new THREE.Triangle(a, b, c)
      triangles.push(triangle)
      for (let x = Math.floor(Math.min(a.x, b.x, c.x) / CELL); x <= Math.floor(Math.max(a.x, b.x, c.x) / CELL); x++) for (let z = Math.floor(Math.min(a.z, b.z, c.z) / CELL); z <= Math.floor(Math.max(a.z, b.z, c.z) / CELL); z++) {
        const key = x * 4096 + z, list = columns.get(key)
        if (list) list.push(triangle)
        else columns.set(key, [triangle])
      }
    }
    parts.push({ name: `${mesh.name}@${mesh.parent!.name}`, box, columns, triangles })
  })
  return parts
}

/** What moves over the trunk, and may lie on it. */
const LIMB = /^skin:(upperArm|forearm|shank)/
/** Farther than this from any other skin a piece is not lying on it, metres: a shell stands this much off. */
const OVER_SKIN = 0.045
/** Nearer than this to a swivel the strap is where the gun is, metres. */
const ON_SWIVEL = 0.07

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0)

const ray = new THREE.Ray(), met = new THREE.Vector3(), facing = new THREE.Vector3(), edge = new THREE.Vector3()
/** The skin over the point and under it both show it their inner face (some parts are open tubes, so crossings are not counted). */
const encloses = (part: Part, at: THREE.Vector3): boolean => {
  if (!part.box.containsPoint(at)) return false
  const column = part.columns.get(cellOf(at.x, at.z))
  if (!column) return false
  return [UP, DOWN].every((way) => {
    ray.set(at, way)
    let nearest = Infinity, isInner = false
    for (const { a, b, c } of column) {
      if (!ray.intersectTriangle(a, b, c, false, met)) continue
      const far = met.distanceTo(at)
      if (far >= nearest) continue
      nearest = far
      isInner = facing.subVectors(c, b).cross(edge.subVectors(a, b)).dot(way) > 0
    }
    return isInner
  })
}
const closest = new THREE.Vector3()
/** How far the nearest skin of the part is, if nearer than `within`; the point of it into `into`. */
const nearestOn = (part: Part, at: THREE.Vector3, within: number, into: THREE.Vector3): number => {
  let least = within
  for (const triangle of part.triangles) {
    if (Math.min(triangle.a.y, triangle.b.y, triangle.c.y) - at.y > least || at.y - Math.max(triangle.a.y, triangle.b.y, triangle.c.y) > least) continue
    const far = triangle.closestPointToPoint(at, closest).distanceTo(at)
    if (far >= least) continue
    least = far
    into.copy(closest)
  }
  return least
}

/** How deep each worn piece is in the drawn skin, now; only the pieces that are. */
export const wornInBody = (root: THREE.Object3D, pieces: readonly WornPiece[], passes?: (piece: string, part: string, at: THREE.Vector3) => boolean): Map<string, Sunk> => {
  const points = pieces.map(({ name, meshes }) => {
    const seen = new Map<string, THREE.Vector3>()
    for (const mesh of meshes) samplesOf(mesh, seen)
    return { name, at: [...seen.values()] }
  })
  // the sling's ends are on the gun: there it is the gun that is by the forearm of the hand on its grip
  const swivels: THREE.Vector3[] = []
  root.getObjectByName('long-gun-sling')?.children.forEach((node) => void (node.name !== 'long-gun-strap' && swivels.push(node.getWorldPosition(new THREE.Vector3()))))
  for (const each of points) if (each.name === 'sling') each.at = each.at.filter((at) => swivels.every((end) => end.distanceTo(at) > ON_SWIVEL))
  const parts = skinOf(root, new THREE.Box3().setFromPoints(points.flatMap(({ at }) => at)))
  const hit = new THREE.Vector3(), near = new THREE.Vector3(), skin = new THREE.Vector3()
  const out = new Map<string, Sunk>()
  for (const { name, at: all } of points) {
    let worst: { depth: number; part: string; at: THREE.Vector3 } | null = null, count = 0
    for (const at of all) {
      for (const part of parts) {
        if (!part.box.containsPoint(at) || passes?.(name, part.name, at)) continue
        if (!encloses(part, at)) continue
        let depth = nearestOn(part, at, Infinity, near)
        // a limb laid on the trunk covers what is worn there: only how much deeper the piece is than the skin it lies on counts
        if (LIMB.test(part.name)) {
          let under: Part | null = null, far = OVER_SKIN
          for (const other of parts) {
            if (other === part || other.box.distanceToPoint(at) > far) continue
            const reach = nearestOn(other, at, far, hit)
            if (reach >= far) continue
            far = reach
            under = other
            skin.copy(hit)
          }
          if (under && encloses(part, skin)) depth -= nearestOn(part, skin, Infinity, near)
        }
        if (depth <= GRAZE) continue
        count++
        if (!worst || depth > worst.depth) worst = { depth, part: part.name, at }
      }
    }
    if (worst) out.set(name, { ...worst, count })
  }
  return out
}

const OWN: readonly (readonly [RegExp, string])[] = [
  [/^carry:belt$/, 'belt'], [/^carry:vest$/, 'vest'], [/^carry:strap/, 'limb strap'], [/^holster:/, 'holster'], [/^pouch:accessories/, 'kit'], [/^pouch:/, 'magazine pouch'],
  [/^shell-carrier$/, 'shell belt'], [/^bandolier-strap$/, 'bandolier'], [/^shell-bandolier$/, 'bandolier shells'], [/^long-gun-strap$/, 'sling'],
]
/** What the body wears, each piece with its drawn meshes. */
export const wornPieces = (root: THREE.Object3D): WornPiece[] => {
  const found = new Map<string, THREE.Mesh[]>()
  root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    for (let at: THREE.Object3D | null = mesh; at && at !== root; at = at.parent) {
      const name = OWN.find(([own]) => own.test(at!.name))?.[1]
      if (!name) continue
      const list = found.get(name)
      if (list) list.push(mesh)
      else found.set(name, [mesh])
      break
    }
  })
  return [...found].map(([name, meshes]) => ({ name, meshes }))
}
