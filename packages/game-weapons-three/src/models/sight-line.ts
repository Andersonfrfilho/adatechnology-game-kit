import type * as THREE_NS from 'three'

import { LENS_MATERIALS } from './kit'
import type { WeaponModel } from './types'

/**
 * The line a gun is aimed along, in the space the model's root hangs in (x along the barrel, y up): the eye is put on it, so the front sight (or the optic's glass) is at the centre
 * of the view. `front` is the point the eye looks at down it: the top of the front sight, the middle of an optic's front glass, or the highest point of the muzzle end of a gun
 * drawn without either, and how far to the side of the bore the sights are (z: a launcher's are left of its tube); `slope` is how much the line rises toward the rear per metre (0 level with the bore), so it clears the rear sight: a gun whose rear sight stands higher
 * than its front one is aimed with the muzzle that much up, as a real one is.
 */
export type SightLine = {
  readonly front: THREE_NS.Vector3
  readonly slope: number
  /** The model's x the eye is at when the gun is aimed (`EyeRule`); absent, the eye is behind the whole gun. */
  readonly eye?: number
}

/**
 * Where a shooter's eye is along a gun aimed at the shoulder, model x: `cheek` metres ahead of the gun's rear end (the cheek on the comb, the butt plate behind the eye), or `relief`
 * metres behind the rear end of its sights (an optic's eyepiece, a rear aperture), `cheek` ahead of the rear end when it has none. What is behind the eye is out of the view.
 * `comb`: how far under the line of the sights the gun must be where the face lies (`CHEEK_LENGTH` either side of the eye) for it to be laid there; a gun higher there, or with a
 * magazine on top under the face, has no comb (a launcher made to hang under a rifle, a receiver as tall as the sights, the P90), and the eye stays behind the whole of it.
 * `held`: a gun whose rear end is nearer its trigger than `reaches` metres does not get to the shoulder: it is held out as far as one with a stock `pull` metres long, never nearer the
 * eye than `behind` metres from its rear end, and the eye is over the comb it does not have.
 */
export type EyeRule = { readonly cheek: number; readonly relief?: number; readonly comb?: number; readonly held?: { readonly reaches: number; readonly pull: number; readonly behind: number } }

/** How far either side of the eye (metres) the face lies on the comb: the cheekbone under the eye. */
const CHEEK_LENGTH = 0.04

/** The most a sight line rises toward the rear, per metre: a rear sight a few millimetres over the front one on a short sight radius (about 3 degrees). */
const MAX_SLOPE = 0.05
/** The bins of the gun's side outline, metres along the barrel. */
const PROFILE_BIN = 0.002
/** How many times the front sight may move forward onto something over the line (`overAhead`). */
const FORWARD_STEPS = 6
/** How far across (metres) from the plane of an optic's front glass another glass is still of the same optic. */
const ON_CENTRE = 0.006
/** A vertex this near the middle plane (metres) is on it. */
const ON_PLANE = 1e-4
/** How far over the highest thing between the cheek and the front sight the eye looks, metres: the rear sight's edge under the line, not on it. */
const SIGHT_CLEARANCE = 0.0015
/** How far behind its top the front sight's own block reaches, metres: the post and its base, which the line passes over by definition. */
const FRONT_SIGHT_LENGTH = 0.02

type Visit = (point: THREE_NS.Vector3, mesh: THREE_NS.Mesh) => void

/**
 * Where `node` is in the space `frame` hangs in: the product of the local matrices from `frame` down to it. Built from the local matrices and not by undoing the world's, so the
 * gun is measured the same however it is turned and moved in the world (undoing a turned world leaves noise that flips which side of the middle plane a vertex is on).
 */
function frameMatrix(node: THREE_NS.Object3D, frame: THREE_NS.Object3D, target: THREE_NS.Matrix4): THREE_NS.Matrix4 {
  target.identity()
  for (let at: THREE_NS.Object3D | null = node; at; at = at.parent) {
    target.premultiply(at.matrix)
    if (at === frame) return target
  }
  throw new Error('sight-line: the node is not under the gun')
}

/** Every vertex of the visible meshes under `root`, in the space `frame` hangs in (the gun's root, so a part is measured where the gun is aimed from). */
function eachVertex(THREE: typeof THREE_NS, root: THREE_NS.Object3D, visit: Visit, frame: THREE_NS.Object3D = root): void {
  frame.updateWorldMatrix(true, true)
  const matrix = new THREE.Matrix4()
  const point = new THREE.Vector3()
  root.traverseVisible((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    frameMatrix(mesh, frame, matrix)
    for (let i = 0; i < position.count; i++) visit(point.fromBufferAttribute(position, i).applyMatrix4(matrix), mesh)
  })
}

/** The box of every visible mesh under `root`, in the gun's frame. */
function meshBoxes(THREE: typeof THREE_NS, root: THREE_NS.Object3D): Map<THREE_NS.Mesh, THREE_NS.Box3> {
  const boxes = new Map<THREE_NS.Mesh, THREE_NS.Box3>()
  eachVertex(THREE, root, (point, mesh) => {
    const box = boxes.get(mesh) ?? new THREE.Box3()
    boxes.set(mesh, box.expandByPoint(point))
  })
  return boxes
}

const isGlass = (mesh: THREE_NS.Mesh): boolean => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((material) => LENS_MATERIALS.has(material))

/** The middle of an optic's front glass and the height of its axis, when the gun wears one (its glass meshes), or null. */
function opticLine(THREE: typeof THREE_NS, boxes: ReadonlyMap<THREE_NS.Mesh, THREE_NS.Box3>): SightLine | null {
  const glasses = [...boxes].filter(([mesh]) => isGlass(mesh)).map(([, box]) => box)
  if (glasses.length === 0) return null
  // the optic's foremost glass, and the glasses of the same optic (in its plane: a scope's eyepiece, not a second sight's glass to one side)
  const centres = glasses.map((box) => box.getCenter(new THREE.Vector3()))
  const front = centres.reduce((best, centre) => (centre.x > best.x ? centre : best))
  const rear = centres.filter((centre) => Math.abs(centre.z - front.z) < ON_CENTRE).reduce((best, centre) => (centre.x < best.x ? centre : best))
  return { front, slope: front.x > rear.x ? (rear.y - front.y) / (front.x - rear.x) : 0 }
}

/**
 * The rear end of the sights the eye looks through, model x: the rearmost part on the axis of an optic (its eyepiece: a rubber eyecup, the tube), else the rearmost sight block
 * (`ModelParts.sights`); null for sights drawn into the gun.
 */
function sightsRear(THREE: typeof THREE_NS, model: WeaponModel, boxes: ReadonlyMap<THREE_NS.Mesh, THREE_NS.Box3>, optic: SightLine | null): number | null {
  if (optic) {
    let rear = Infinity
    const centre = new THREE.Vector3()
    for (const box of boxes.values()) {
      box.getCenter(centre)
      if (Math.abs(centre.y - optic.front.y) < ON_CENTRE && Math.abs(centre.z - optic.front.z) < ON_CENTRE) rear = Math.min(rear, box.min.x)
    }
    return rear
  }
  const sights = (model.parts.sights ?? []).filter((sight) => sight.visible)
  if (sights.length === 0) return null
  let rear = Infinity
  for (const sight of sights) eachVertex(THREE, sight, (point) => void (rear = Math.min(rear, point.x)), model.root)
  return rear
}

/** The top middle of the foremost sight block (`ModelParts.sights`), or null; measured vertex by vertex in the gun's frame, so it does not depend on how the gun is turned in the world. */
function frontSightTop(THREE: typeof THREE_NS, model: WeaponModel): THREE_NS.Vector3 | null {
  const sights = (model.parts.sights ?? []).filter((sight) => sight.visible)
  if (sights.length === 0) return null
  const tops = sights.map((sight) => {
    const box = new THREE.Box3()
    eachVertex(THREE, sight, (point) => void box.expandByPoint(point), model.root)
    return box
  })
  const front = tops.reduce((best, box) => (box.max.x > best.max.x ? box : best))
  return new THREE.Vector3((front.min.x + front.max.x) / 2, front.max.y, (front.min.z + front.max.z) / 2)
}

/** The middle of the rear sight's hole (`ModelParts.aperture`), in the gun's frame, or null. */
function apertureCentre(THREE: typeof THREE_NS, model: WeaponModel): THREE_NS.Vector3 | null {
  const aperture = model.parts.aperture
  if (!aperture?.visible) return null
  const box = new THREE.Box3()
  eachVertex(THREE, aperture, (point) => void box.expandByPoint(point), model.root)
  return box.isEmpty() ? null : box.getCenter(new THREE.Vector3())
}

/** Every point where the visible meshes under `root` meet the plane z = `across` (the middle plane, or the plane of sights to one side), in the space `root` hangs in: the gun's outline seen from the side, along its sight line. */
function eachOnPlane(THREE: typeof THREE_NS, root: THREE_NS.Object3D, across: number, visit: (point: THREE_NS.Vector3) => void, rings: readonly THREE_NS.Object3D[]): void {
  root.updateWorldMatrix(true, true)
  const matrix = new THREE.Matrix4()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  const cut = new THREE.Vector3()
  const edge = (from: THREE_NS.Vector3, to: THREE_NS.Vector3): void => {
    const a = from.z - across
    const b = to.z - across
    if (Math.abs(a) <= ON_PLANE) visit(from)
    if (a === b || a * b > 0) return
    visit(cut.lerpVectors(from, to, a / (a - b)))
  }
  root.traverseVisible((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position || rings.includes(node)) return
    frameMatrix(mesh, root, matrix)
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

/** The top of the gun's side outline on the plane z = `across`, in bins of `PROFILE_BIN` metres along x: [x, highest y] from the rear to the muzzle; without the `rings` the eye looks through. */
function topProfile(THREE: typeof THREE_NS, root: THREE_NS.Object3D, across: number, rings: readonly THREE_NS.Object3D[] = []): Array<readonly [number, number]> {
  const tops = new Map<number, number>()
  eachOnPlane(THREE, root, across, (point) => {
    const bin = Math.round(point.x / PROFILE_BIN)
    tops.set(bin, Math.max(tops.get(bin) ?? -Infinity, point.y))
  }, rings)
  return [...tops.entries()].sort((a, b) => a[0] - b[0]).map(([bin, y]) => [bin * PROFILE_BIN, y] as const)
}

/**
 * The top of the front sight's own block (a post's top, a hood's crown), which the line rests on: the highest point of the outline from `FRONT_SIGHT_LENGTH` behind it to it, so nothing
 * of the block behind the top stands over it. Walks from `front` to such a point; each step only rises, so it ends.
 */
function blockTop(profile: ReadonlyArray<readonly [number, number]>, front: readonly [number, number]): readonly [number, number] {
  let top = front
  for (let moved = true; moved; ) {
    moved = false
    const at = top
    for (const point of profile) {
      if (point[0] >= at[0] - FRONT_SIGHT_LENGTH && point[0] <= at[0] + PROFILE_BIN && point[1] > top[1]) {
        top = point
        moved = true
      }
    }
  }
  return top
}

/** How much a line from the eye (at `eye`) onto `front` must rise toward the rear to pass over every point of `profile` between the eye and the front sight's own block. */
function slopeOver(profile: ReadonlyArray<readonly [number, number]>, front: readonly [number, number], eye: number): number {
  let slope = 0
  for (const [x, y] of profile) {
    if (x >= front[0]) break
    // behind the eye: the stock under the cheek, out of the view
    if (x <= eye) continue
    // the front sight's own block is under its top (`blockTop`)
    if (x >= front[0] - FRONT_SIGHT_LENGTH) continue
    slope = Math.max(slope, (y + SIGHT_CLEARANCE - front[1]) / (front[0] - x))
  }
  return slope
}

/**
 * The front sight of a gun drawn without a named block: the foremost top of its outline, in its front half, that a line rising no more than `MAX_SLOPE` toward the rear can rest on
 * over everything behind it (a post on the barrel, the front of a carry handle's sight); the one needing the least rise when none can.
 */
function drawnFront(THREE: typeof THREE_NS, profile: ReadonlyArray<readonly [number, number]>, eye: number): SightLine | null {
  const first = profile[0]
  const last = profile[profile.length - 1]
  if (!first || !last) return null
  const half = (first[0] + last[0]) / 2
  let best: SightLine | null = null
  for (let i = profile.length - 1; i >= 0; i--) {
    const candidate = profile[i]
    if (!candidate || candidate[0] < half) break
    const point = blockTop(profile, candidate)
    const slope = slopeOver(profile, point, eye)
    if (slope <= MAX_SLOPE) return { front: new THREE.Vector3(point[0], point[1], 0), slope }
    if (!best || slope < best.slope) best = { front: new THREE.Vector3(point[0], point[1], 0), slope }
  }
  return best
}

/**
 * The line moved up onto what stands over it ahead of its front sight (a muzzle device, a suppressor drawn taller than the post): the eye rests the line on the highest thing at the
 * front, the one it would see over the post. Settles in a few steps: each one moves the front sight forward and up.
 */
function overAhead(THREE: typeof THREE_NS, profile: ReadonlyArray<readonly [number, number]>, line: SightLine, eye: number): SightLine {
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
    current = { front: new THREE.Vector3(top[0], top[1], 0), slope: slopeOver(profile, top, eye) }
  }
  return current
}

/**
 * The sight line of a gun (`SightLine`): through an optic's glass when it wears one; else over the front sight, raised over whatever on the middle plane stands higher between the
 * eye and that sight (a rear sight block, a hammer, a receiver's cover), so nothing hides the front sight from the eye. `eye` places the eye along the gun (`EyeRule`); without one
 * it is behind the whole gun.
 */
export function sightLineOf(THREE: typeof THREE_NS, model: WeaponModel, eye?: EyeRule): SightLine {
  const boxes = meshBoxes(THREE, model.root)
  const optic = opticLine(THREE, boxes)
  const named = optic ? null : frontSightTop(THREE, model)
  const aperture = named && apertureCentre(THREE, model)
  // sights to one side of the bore (a launcher's, left of its tube) are looked along in their own plane
  const profile = topProfile(THREE, model.root, optic?.front.z ?? named?.z ?? 0, model.parts.sightRings)
  const measured: Measured = { boxes, optic, named, aperture, profile, handgun: model.parts.family === 'pistol' }
  const behind = lineFor(THREE, measured, -Infinity)
  if (!eye) return behind
  let rear = Infinity
  for (const box of boxes.values()) rear = Math.min(rear, box.min.x)
  const heldAt = eye.held ? heldOutEye(THREE, model, rear, eye.cheek, eye.held) : null
  if (heldAt !== null) return { ...lineFor(THREE, measured, heldAt), eye: heldAt }
  const sightsEnd = eye.relief === undefined ? null : sightsRear(THREE, model, boxes, optic)
  const eyeAt = sightsEnd !== null && eye.relief !== undefined ? sightsEnd - eye.relief : rear + eye.cheek
  const line = lineFor(THREE, measured, eyeAt)
  if (eye.comb !== undefined && (magazineUnderFace(THREE, model, eyeAt) || !hasComb(THREE, model.root, { line, eye: eyeAt, comb: eye.comb }))) return behind
  return { ...line, eye: eyeAt }
}

/** Where the eye is behind a gun too short behind its trigger for the shoulder (`EyeRule.held`), model x; null: it gets there, or it has no trigger drawn. */
function heldOutEye(THREE: typeof THREE_NS, model: WeaponModel, rear: number, cheek: number, held: NonNullable<EyeRule['held']>): number | null {
  if (!model.parts.trigger) return null
  model.root.updateWorldMatrix(true, true)
  const trigger = model.root.worldToLocal(model.parts.trigger.getWorldPosition(new THREE.Vector3())).x
  return trigger - rear >= held.reaches ? null : Math.min(trigger - held.pull + cheek, rear - held.behind)
}

/** Whether a magazine fed from the top (all of it over the bore, as the P90's) lies where the face would: the cheek rests on a stock, never on a magazine that comes off. */
function magazineUnderFace(THREE: typeof THREE_NS, model: WeaponModel, eye: number): boolean {
  const magazine = model.parts.mag
  if (!magazine?.visible) return false
  const box = new THREE.Box3()
  eachVertex(THREE, magazine, (point) => void box.expandByPoint(point), model.root)
  return !box.isEmpty() && box.min.y > 0 && box.max.x >= eye - CHEEK_LENGTH && box.min.x <= eye + CHEEK_LENGTH
}

/**
 * Whether the gun is at least `comb` under the line of the sights where the cheek lies, from `CHEEK_LENGTH` behind the eye to the eye: every piece of its surface on the plane of
 * the sights (where a triangle crosses that plane), at its ends inside that stretch.
 */
function hasComb(THREE: typeof THREE_NS, root: THREE_NS.Object3D, { line, eye, comb }: { readonly line: SightLine; readonly eye: number; readonly comb: number }): boolean {
  const from = eye - CHEEK_LENGTH
  const to = eye + CHEEK_LENGTH
  const lineAt = (x: number): number => line.front.y + line.slope * (line.front.x - x)
  const across = line.front.z
  root.updateWorldMatrix(true, true)
  const matrix = new THREE.Matrix4()
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  const cuts: THREE_NS.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  let clear = true
  root.traverseVisible((node) => {
    const mesh = node as THREE_NS.Mesh
    const position = clear && mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    frameMatrix(mesh, root, matrix)
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i + 2 < count && clear; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix))
      let found = 0
      for (let k = 0; k < 3; k++) {
        const a = corners[k]!
        const b = corners[(k + 1) % 3]!
        const da = a.z - across
        const db = b.z - across
        if (da === db || da * db > 0) continue
        cuts[found++]!.lerpVectors(a, b, da / (da - db))
      }
      if (found < 2) continue
      // the piece of the surface on the plane, from one cut to the other, inside the cheek's stretch
      const [p, q] = cuts[0]!.x <= cuts[1]!.x ? [cuts[0]!, cuts[1]!] : [cuts[1]!, cuts[0]!]
      if (q.x < from || p.x > to) continue
      for (const x of [Math.max(p.x, from), Math.min(q.x, to)]) {
        const y = q.x - p.x < 1e-9 ? Math.max(p.y, q.y) : p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x)
        if (y > lineAt(x) - comb) clear = false
      }
    }
  })
  return clear
}

type Measured = {
  readonly boxes: ReadonlyMap<THREE_NS.Mesh, THREE_NS.Box3>
  readonly optic: SightLine | null
  readonly named: THREE_NS.Vector3 | null
  readonly aperture: THREE_NS.Vector3 | null
  readonly profile: ReadonlyArray<readonly [number, number]>
  readonly handgun: boolean
}

/** The sight line seen from an eye at model x `eye` (`-Infinity`: behind the whole gun). */
function lineFor(THREE: typeof THREE_NS, { boxes, optic, named, aperture, profile, handgun }: Measured, eye: number): SightLine {
  if (optic) return optic
  if (named) {
    const top = blockTop(profile, [named.x, named.y])
    // through a rear aperture the line runs from its middle onto the front sight, not over its rim
    if (aperture) return { front: new THREE.Vector3(top[0], top[1], named.z), slope: (aperture.y - top[1]) / (top[0] - aperture.x) }
    const line = { front: new THREE.Vector3(top[0], top[1], named.z), slope: slopeOver(profile, top, eye) }
    // a suppressor thicker than a pistol's low sights are tall is looked over
    return handgun ? overAhead(THREE, profile, line, eye) : line
  }
  const drawn = drawnFront(THREE, profile, eye)
  if (drawn) return overAhead(THREE, profile, drawn, eye)
  const box = new THREE.Box3()
  for (const meshBox of boxes.values()) box.union(meshBox)
  return { front: new THREE.Vector3(box.max.x, box.max.y, 0), slope: 0 }
}
