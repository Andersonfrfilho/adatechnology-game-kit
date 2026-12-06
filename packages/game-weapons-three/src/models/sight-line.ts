import type * as THREE_NS from 'three'

import { LENS_MATERIALS } from './kit'
import type { WeaponModel } from './types'

/**
 * The line a gun is aimed along, in the space the model's root hangs in (x along the barrel, y up): the eye is put on it, so the front sight (or the optic's glass) is at the centre
 * of the view. `front` is the point the eye looks at down it: the top of the front sight, the middle of an optic's front glass, or the highest point of the muzzle end of a gun
 * drawn without either; `slope` is how much the line rises toward the rear per metre (0 level with the bore), so it clears the rear sight: a gun whose rear sight stands higher
 * than its front one is aimed with the muzzle that much up, as a real one is.
 */
export type SightLine = { readonly front: THREE_NS.Vector3; readonly slope: number }

/** The most a sight line rises toward the rear, per metre: a rear sight a few millimetres over the front one on a short sight radius (about 3 degrees). */
const MAX_SLOPE = 0.05
/** The bins of the gun's side outline, metres along the barrel. */
const PROFILE_BIN = 0.002
/** How many times the front sight may move forward onto something over the line (`overAhead`). */
const FORWARD_STEPS = 6
/** How far from the middle plane (z = 0) an optic's glass still lies on the line of the sights, metres. */
const ON_CENTRE = 0.006
/** A vertex this near the middle plane (metres) is on it. */
const ON_PLANE = 1e-4
/** How far over the highest thing between the cheek and the front sight the eye looks, metres: the rear sight's edge under the line, not on it. */
const SIGHT_CLEARANCE = 0.0015
/** How far behind its top the front sight's own block reaches, metres: the post and its base, which the line passes over by definition. */
const FRONT_SIGHT_LENGTH = 0.02

type Visit = (point: THREE_NS.Vector3, mesh: THREE_NS.Mesh) => void

/** Every vertex of the visible meshes under `root`, in the space `root` hangs in. */
function eachVertex(THREE: typeof THREE_NS, root: THREE_NS.Object3D, visit: Visit): void {
  root.updateWorldMatrix(true, true)
  const toParent = root.parent ? root.parent.matrixWorld.clone().invert() : new THREE.Matrix4()
  const matrix = new THREE.Matrix4()
  const point = new THREE.Vector3()
  root.traverseVisible((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    matrix.multiplyMatrices(toParent, mesh.matrixWorld)
    for (let i = 0; i < position.count; i++) visit(point.fromBufferAttribute(position, i).applyMatrix4(matrix), mesh)
  })
}

/** The middle of an optic's front glass and the height of its axis, when the gun wears one (its glass meshes), or null. */
function opticLine(THREE: typeof THREE_NS, root: THREE_NS.Object3D): SightLine | null {
  const glasses: THREE_NS.Box3[] = []
  const boxes = new Map<THREE_NS.Mesh, THREE_NS.Box3>()
  eachVertex(THREE, root, (point, mesh) => {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    if (!materials.some((material) => LENS_MATERIALS.has(material))) return
    const box = boxes.get(mesh) ?? new THREE.Box3()
    boxes.set(mesh, box.expandByPoint(point))
  })
  glasses.push(...boxes.values())
  // a glass on the gun's middle plane: the lenses of a scope or a sight, not a laser's or a light's aperture to one side
  const onAxis = glasses.filter((box) => Math.abs((box.min.z + box.max.z) / 2) < ON_CENTRE)
  if (onAxis.length === 0) return null
  const centres = onAxis.map((box) => box.getCenter(new THREE.Vector3()))
  const front = centres.reduce((best, centre) => (centre.x > best.x ? centre : best))
  const rear = centres.reduce((best, centre) => (centre.x < best.x ? centre : best))
  return { front, slope: front.x > rear.x ? (rear.y - front.y) / (front.x - rear.x) : 0 }
}

/** The top middle of the foremost sight block (`ModelParts.sights`), or null. */
function frontSightTop(THREE: typeof THREE_NS, model: WeaponModel): THREE_NS.Vector3 | null {
  const sights = (model.parts.sights ?? []).filter((sight) => sight.visible)
  if (sights.length === 0) return null
  const toParent = model.root.parent ? model.root.parent.matrixWorld.clone().invert() : new THREE.Matrix4()
  model.root.updateWorldMatrix(true, true)
  const tops = sights.map((sight) => new THREE.Box3().setFromObject(sight).applyMatrix4(toParent))
  const front = tops.reduce((best, box) => (box.max.x > best.max.x ? box : best))
  return new THREE.Vector3((front.min.x + front.max.x) / 2, front.max.y, 0)
}

/** Every point where the visible meshes under `root` meet its middle plane (z = 0), in the space `root` hangs in: the gun's outline seen from the side, along its sight line. */
function eachOnMiddle(THREE: typeof THREE_NS, root: THREE_NS.Object3D, visit: (point: THREE_NS.Vector3) => void): void {
  root.updateWorldMatrix(true, true)
  const toParent = root.parent ? root.parent.matrixWorld.clone().invert() : new THREE.Matrix4()
  const matrix = new THREE.Matrix4()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  const cut = new THREE.Vector3()
  const edge = (from: THREE_NS.Vector3, to: THREE_NS.Vector3): void => {
    if (Math.abs(from.z) <= ON_PLANE) visit(from)
    if (from.z === to.z || from.z * to.z > 0) return
    visit(cut.lerpVectors(from, to, from.z / (from.z - to.z)))
  }
  root.traverseVisible((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    matrix.multiplyMatrices(toParent, mesh.matrixWorld)
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i + 2 < count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix))
      edge(corners[0], corners[1])
      edge(corners[1], corners[2])
      edge(corners[2], corners[0])
    }
  })
}

/** The top of the gun's side outline on its middle plane, in bins of `PROFILE_BIN` metres along x: [x, highest y] from the rear to the muzzle. */
function topProfile(THREE: typeof THREE_NS, root: THREE_NS.Object3D): Array<readonly [number, number]> {
  const tops = new Map<number, number>()
  eachOnMiddle(THREE, root, (point) => {
    const bin = Math.round(point.x / PROFILE_BIN)
    tops.set(bin, Math.max(tops.get(bin) ?? -Infinity, point.y))
  })
  return [...tops.entries()].sort((a, b) => a[0] - b[0]).map(([bin, y]) => [bin * PROFILE_BIN, y] as const)
}

/** The top of the front sight's own block: the highest point of the outline from `FRONT_SIGHT_LENGTH` behind `front` to it (a post's top, a hood's crown), which the line rests on. */
function blockTop(profile: ReadonlyArray<readonly [number, number]>, front: readonly [number, number]): readonly [number, number] {
  let top = front
  for (const point of profile) if (point[0] >= front[0] - FRONT_SIGHT_LENGTH && point[0] <= front[0] + PROFILE_BIN && point[1] > top[1]) top = point
  return top
}

/** How much a line from the eye onto `front` must rise toward the rear to pass over every point of `profile` behind the front sight's own block. */
function slopeOver(profile: ReadonlyArray<readonly [number, number]>, front: readonly [number, number]): number {
  let slope = 0
  for (const [x, y] of profile) {
    if (x >= front[0]) break
    // the front sight's own block is under its top; anything of it standing higher is the top the line has to rest on instead
    if (x >= front[0] - FRONT_SIGHT_LENGTH) {
      if (y > front[1]) return Infinity
      continue
    }
    slope = Math.max(slope, (y + SIGHT_CLEARANCE - front[1]) / (front[0] - x))
  }
  return slope
}

/**
 * The front sight of a gun drawn without a named block: the foremost top of its outline, in its front half, that a line rising no more than `MAX_SLOPE` toward the rear can rest on
 * over everything behind it (a post on the barrel, the front of a carry handle's sight); the one needing the least rise when none can.
 */
function drawnFront(THREE: typeof THREE_NS, profile: ReadonlyArray<readonly [number, number]>): SightLine | null {
  const first = profile[0]
  const last = profile[profile.length - 1]
  if (!first || !last) return null
  const half = (first[0] + last[0]) / 2
  let best: SightLine | null = null
  for (let i = profile.length - 1; i >= 0; i--) {
    const candidate = profile[i]
    if (!candidate || candidate[0] < half) break
    const point = blockTop(profile, candidate)
    const slope = slopeOver(profile, point)
    if (slope <= MAX_SLOPE) return { front: new THREE.Vector3(point[0], point[1], 0), slope }
    if (!best || slope < best.slope) best = { front: new THREE.Vector3(point[0], point[1], 0), slope }
  }
  return best
}

/**
 * The line moved up onto what stands over it ahead of its front sight (a muzzle device, a suppressor drawn taller than the post): the eye rests the line on the highest thing at the
 * front, the one it would see over the post. Settles in a few steps: each one moves the front sight forward and up.
 */
function overAhead(THREE: typeof THREE_NS, profile: ReadonlyArray<readonly [number, number]>, line: SightLine): SightLine {
  let current = line
  for (let step = 0; step < FORWARD_STEPS; step++) {
    const { front, slope } = current
    let worst: readonly [number, number] | null = null
    let worstOver = 0
    for (const point of profile) {
      if (point[0] <= front.x + PROFILE_BIN) continue
      const over = point[1] - (front.y - slope * (point[0] - front.x))
      if (over > worstOver) {
        worstOver = over
        worst = point
      }
    }
    if (!worst) return current
    const top = blockTop(profile, worst)
    current = { front: new THREE.Vector3(top[0], top[1], 0), slope: slopeOver(profile, top) }
  }
  return current
}

/**
 * The sight line of a gun (`SightLine`): through an optic's glass when it wears one; else over the front sight, raised over whatever on the middle plane stands higher between the
 * cheek and that sight (a rear sight block, a hammer, a receiver's cover), so nothing hides the front sight from the eye.
 */
export function sightLineOf(THREE: typeof THREE_NS, model: WeaponModel): SightLine {
  const optic = opticLine(THREE, model.root)
  if (optic) return optic
  const box = new THREE.Box3().setFromObject(model.root)
  if (model.root.parent) box.applyMatrix4(model.root.parent.matrixWorld.clone().invert())
  // the eye is behind the whole gun (`VIEW_HOLD`): the line from the front sight clears everything from the gun's rear end to that sight, the least it has to rise
  const profile = topProfile(THREE, model.root)
  const named = frontSightTop(THREE, model)
  if (named) {
    const top = blockTop(profile, [named.x, named.y])
    return { front: new THREE.Vector3(top[0], top[1], 0), slope: slopeOver(profile, top) }
  }
  const drawn = drawnFront(THREE, profile)
  return (drawn && overAhead(THREE, profile, drawn)) ?? { front: new THREE.Vector3(box.max.x, box.max.y, 0), slope: 0 }
}
