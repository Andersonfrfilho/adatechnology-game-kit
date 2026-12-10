/**
 * Fits the drawn model of an item (the sneaker, the hat, the glasses, the glove, the bag: the item's own catalogue drawing) onto the part of the body it is worn on: turned
 * from the way it lies on a table to the way it sits on the body, scaled to the part's measure and seated against it. Every fit answers an object to parent on the bone.
 */
import type * as THREE_NS from 'three'

import { radialCrossings } from './outfit-radial'
import { subdivided, trianglesIn } from './outfit-surface'

type Three = typeof THREE_NS

export const sizeOf = (THREE: Three, box: THREE_NS.Box3): THREE_NS.Vector3 => box.getSize(new THREE.Vector3())
export const centreOf = (THREE: Three, box: THREE_NS.Box3): THREE_NS.Vector3 => box.getCenter(new THREE.Vector3())

/** A copy of the model wrapped so it can be placed by one matrix: its own placement (where it lay in the world) is dropped, its scale kept. */
const wrap = (THREE: Three, model: THREE_NS.Object3D): { wrapper: THREE_NS.Group; inner: THREE_NS.Object3D } => {
  const inner = model.clone(true)
  inner.position.set(0, 0, 0)
  inner.quaternion.identity()
  inner.visible = true
  const wrapper = new THREE.Group()
  wrapper.matrixAutoUpdate = false
  wrapper.add(inner)
  inner.traverse((object) => {
    object.castShadow = true
  })
  return { wrapper, inner }
}

const boxUnder = (THREE: Three, wrapper: THREE_NS.Group, matrix: THREE_NS.Matrix4): THREE_NS.Box3 => {
  wrapper.matrix.copy(matrix)
  wrapper.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(wrapper)
}

/** The box of the model turned by `basis` (before any scale): its size and where its middle is. */
export const modelBox = (THREE: Three, model: THREE_NS.Object3D, basis: THREE_NS.Matrix4): THREE_NS.Box3 => boxUnder(THREE, wrap(THREE, model).wrapper, basis)

/** The box of the vertices of the turned model lying between two heights (fractions of its height): the width of a hat's crown without its brim. */
export const sliceBox = (THREE: Three, model: THREE_NS.Object3D, basis: THREE_NS.Matrix4, from: number, to: number): THREE_NS.Box3 => {
  const { wrapper } = wrap(THREE, model)
  const whole = boxUnder(THREE, wrapper, basis)
  const low = whole.min.y + (whole.max.y - whole.min.y) * from
  const high = whole.min.y + (whole.max.y - whole.min.y) * to
  const slice = new THREE.Box3()
  const point = new THREE.Vector3()
  wrapper.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    const positions = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!positions) return
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld)
      if (point.y >= low && point.y <= high) slice.expandByPoint(point)
    }
  })
  return slice
}

/**
 * The model turned by `basis`, scaled by `scale`, moved by what `place` answers for the box it then has, then carried by `host` (the frame of the part it rides, when the
 * measure was taken in another one).
 */
export const seatModel = (
  THREE: Three,
  model: THREE_NS.Object3D,
  frame: { readonly basis: THREE_NS.Matrix4; readonly scale: THREE_NS.Vector3; readonly host?: THREE_NS.Matrix4 },
  place: (box: THREE_NS.Box3) => THREE_NS.Vector3,
): THREE_NS.Object3D => {
  const { wrapper } = wrap(THREE, model)
  const turned = new THREE.Matrix4().multiplyMatrices(frame.basis, new THREE.Matrix4().makeScale(frame.scale.x, frame.scale.y, frame.scale.z))
  const move = place(boxUnder(THREE, wrapper, turned))
  const seated = new THREE.Matrix4().makeTranslation(move.x, move.y, move.z).multiply(turned)
  wrapper.matrix.copy(frame.host ? new THREE.Matrix4().multiplyMatrices(frame.host, seated) : seated)
  wrapper.updateMatrixWorld(true)
  return wrapper
}

const uniform = (THREE: Three, value: number): THREE_NS.Vector3 => new THREE.Vector3(value, value, value)

/** A shoe lies with its toe at +x and its sole down: turn the toe to +z, scale the length to the foot's, sole on the foot's bottom. `foot` is in the shin's space. */
export const fitShoe = (THREE: Three, model: THREE_NS.Object3D, foot: THREE_NS.Box3): THREE_NS.Object3D => {
  const basis = new THREE.Matrix4().makeRotationY(-Math.PI / 2)
  const scale = uniform(THREE, sizeOf(THREE, foot).z / sizeOf(THREE, modelBox(THREE, model, basis)).z)
  const middle = centreOf(THREE, foot)
  return seatModel(THREE, model, { basis, scale }, (box) => new THREE.Vector3(middle.x - centreOf(THREE, box).x, foot.min.y - box.min.y, middle.z - centreOf(THREE, box).z))
}

/** How far past the front of the head the tip of a hat's visor reaches. */
const VISOR_PAST_FACE = 0.04
/** How much wider than the head the crown is drawn (the hair is inside it). */
const CROWN_EASE = 0.008

/** A low part (a cap's peak, a hard hat's visor) standing out past the middle of the model by more than this share of its width makes the hat's front; the largest such part decides. */
const PEAK_OFFSET = 0.15

/** The turn that brings a hat's peak (a low part standing out to one side) to +z, the way the face looks; a hat with its brim all round, or the peak already at +z, stays. */
const peakForward = (THREE: Three, model: THREE_NS.Object3D): THREE_NS.Matrix4 => {
  const still = new THREE.Matrix4()
  const whole = modelBox(THREE, model, still)
  const wide = sizeOf(THREE, whole)
  const middle = centreOf(THREE, whole)
  const { wrapper } = wrap(THREE, model)
  wrapper.updateMatrixWorld(true)
  let front: { readonly offset: THREE_NS.Vector3; readonly footprint: number } | undefined
  wrapper.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    const box = new THREE.Box3().setFromObject(mesh)
    const offset = centreOf(THREE, box).sub(middle)
    const size = sizeOf(THREE, box)
    if (size.y < wide.y * 0.3 && Math.hypot(offset.x, offset.z) > Math.max(wide.x, wide.z) * PEAK_OFFSET && (!front || size.x * size.z > front.footprint)) front = { offset, footprint: size.x * size.z }
  })
  if (!front) return still
  return new THREE.Matrix4().makeRotationY(Math.atan2(-front.offset.x, front.offset.z))
}

/**
 * A hat stands crown up, its visor turned to +z. The crown (measured above the brim) is scaled to the head's width, the visor tip sits `VISOR_PAST_FACE` past the face, the rim of the
 * brim at `rim` (the top of the brow, so nothing comes down over the eyes) and the top of the crown just over the top of the head. `head` is in the head bone's space.
 */
export const fitHat = (THREE: Three, model: THREE_NS.Object3D, head: THREE_NS.Box3, options: { readonly lift: number; readonly rim: number }): THREE_NS.Object3D => {
  const basis = peakForward(THREE, model)
  const slice = sliceBox(THREE, model, basis, 0.12, 0.3)
  // a low crown may have no vertex in the slice: its width is then the width of its lower half
  const crown = slice.isEmpty() ? sliceBox(THREE, model, basis, 0, 0.6) : slice
  const across = (sizeOf(THREE, head).x + CROWN_EASE) / sizeOf(THREE, crown).x
  const tall = Math.min(across, (head.max.y + options.lift - options.rim) / sizeOf(THREE, modelBox(THREE, model, basis)).y)
  const scale = new THREE.Vector3(across, tall, across)
  const middle = centreOf(THREE, head)
  return seatModel(THREE, model, { basis, scale }, (box) => new THREE.Vector3(middle.x - centreOf(THREE, box).x, head.max.y + options.lift - box.max.y, head.max.z + VISOR_PAST_FACE - box.max.z))
}

/** How far past the head the shell of a helmet is drawn on every side (m): the hair and the skin are inside it. */
const HELMET_EASE = 0.035
/** A flange is a part lower than this share of the model and as wide as this share of it: a brim or base plate, which a helmet worn on the head has none of. */
const FLANGE_HEIGHT = 0.3
const FLANGE_WIDTH = 0.8

/** The visor of a drawn helmet: the part its material tags as glass (its drawing keeps it opaque, dark). */
const isGlass = (material: THREE_NS.Material): boolean => material.userData.tag === 'glass' || material.transparent

/** A copy of the model without its flanges: the low parts as wide as the whole (the base plate drawn under a shell). */
const withoutFlanges = (THREE: Three, model: THREE_NS.Object3D): THREE_NS.Object3D => {
  const copy = model.clone(true)
  copy.updateMatrixWorld(true)
  const whole = new THREE.Box3().setFromObject(copy)
  const flanges: THREE_NS.Object3D[] = []
  copy.traverse((object) => {
    if (!(object as THREE_NS.Mesh).isMesh) return
    const box = new THREE.Box3().setFromObject(object)
    const size = sizeOf(THREE, box)
    const isLow = size.y < sizeOf(THREE, whole).y * FLANGE_HEIGHT && centreOf(THREE, box).y < centreOf(THREE, whole).y
    if (isLow && size.x > sizeOf(THREE, whole).x * FLANGE_WIDTH) flanges.push(object)
  })
  // eslint-disable-next-line kit/no-bare-remove -- the copy was never in a scene and shares its geometry with the catalogue model, which stays
  for (const flange of flanges) flange.removeFromParent()
  return copy
}

/**
 * A closed helmet: its shell is turned so the visor (the see-through part) faces the gaze, its flanges left off, and stretched on each axis to hold the whole head, from just
 * under the chin to just over the crown, every side `HELMET_EASE` past it; there is no brim, and what the shell does not hold (the neck) comes out of its opening.
 */
export const fitHelmet = (THREE: Three, model: THREE_NS.Object3D, head: THREE_NS.Box3, options: { readonly lift: number }): THREE_NS.Object3D => {
  const shell = withoutFlanges(THREE, model)
  const still = new THREE.Matrix4()
  const lenses = lensCentres(THREE, shell, still, isGlass)
  const middle = centreOf(THREE, modelBox(THREE, shell, still))
  const visor = lenses.reduce((sum, lens) => sum.add(lens), new THREE.Vector3()).divideScalar(Math.max(1, lenses.length)).sub(middle)
  const basis = lenses.length > 0 ? new THREE.Matrix4().makeRotationY(Math.atan2(-visor.x, visor.z)) : still
  const lying = sizeOf(THREE, modelBox(THREE, shell, basis))
  const around = sizeOf(THREE, head)
  const scale = new THREE.Vector3((around.x + 2 * HELMET_EASE) / lying.x, (around.y + HELMET_EASE + options.lift) / lying.y, (around.z + 2 * HELMET_EASE) / lying.z)
  const centre = centreOf(THREE, head)
  const seated = seatModel(THREE, shell, { basis, scale }, (box) => new THREE.Vector3(centre.x - centreOf(THREE, box).x, head.min.y - HELMET_EASE / 2 - box.min.y, centre.z - centreOf(THREE, box).z))
  seatDecals(THREE, seated, centre)
  return seated
}

/** A part smaller than this share of the shell's box volume is a decal (a sticker, a badge), not the shell nor its visor. */
const DECAL_VOLUME = 0.05
/** How far past the shell's face a decal's inner side stands (m): on it, never in it. */
const DECAL_LIFT = 0.001
/** The longest edge of a decal before it is laid (m): fine enough that between its corners it follows the shell's curve. */
const DECAL_STEP = 0.006
/** How thick a decal is once laid on the shell (m). */
const DECAL_THICKNESS = 0.003

/**
 * The decals of a seated helmet laid on the shell: each corner of a decal goes to the shell's face along the ray from `centre`, its inner side `DECAL_LIFT` past it and its
 * outer side `DECAL_THICKNESS` further, so a sticker follows the shell's curve and neither cuts it nor floats over it. The decal's geometry is its own copy.
 */
const seatDecals = (THREE: Three, seated: THREE_NS.Object3D, centre: THREE_NS.Vector3): void => {
  const meshes: THREE_NS.Mesh[] = []
  seated.traverse((object) => (object as THREE_NS.Mesh).isMesh && meshes.push(object as THREE_NS.Mesh))
  const volumeOf = (mesh: THREE_NS.Mesh): number => {
    const size = sizeOf(THREE, new THREE.Box3().setFromObject(mesh))
    return size.x * size.y * size.z
  }
  const shell = meshes.reduce((largest, mesh) => (volumeOf(mesh) > volumeOf(largest) ? mesh : largest))
  const surface = radialCrossings(THREE, centre, trianglesIn(THREE, shell, new THREE.Object3D()))
  for (const decal of meshes.filter((mesh) => volumeOf(mesh) < volumeOf(shell) * DECAL_VOLUME)) {
    const geometry = subdivided(THREE, decal.geometry, DECAL_STEP, (a, b) => a.clone().applyMatrix4(decal.matrixWorld).distanceTo(b.clone().applyMatrix4(decal.matrixWorld)))
    const positions = geometry.getAttribute('position')
    const toLocal = decal.matrixWorld.clone().invert()
    const corners = Array.from({ length: positions.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(decal.matrixWorld).sub(centre))
    const middle = corners.reduce((sum, corner) => sum + corner.length(), 0) / Math.max(1, corners.length)
    corners.forEach((out, index) => {
      const outer = surface(out.clone().normalize()).at(-1)
      if (outer === undefined) return
      const radius = outer + DECAL_LIFT + (out.length() > middle ? DECAL_THICKNESS : 0)
      const laid = centre.clone().addScaledVector(out.normalize(), radius).applyMatrix4(toLocal)
      positions.setXYZ(index, laid.x, laid.y, laid.z)
    })
    positions.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    decal.geometry = geometry
  }
  seated.updateMatrixWorld(true)
}

/** The middle of each lens (the see-through meshes) of the model turned by `basis`. */
const lensCentres = (THREE: Three, model: THREE_NS.Object3D, basis: THREE_NS.Matrix4, isLens: (material: THREE_NS.Material) => boolean = (material) => material.transparent): THREE_NS.Vector3[] => {
  const { wrapper } = wrap(THREE, model)
  wrapper.matrix.copy(basis)
  wrapper.updateMatrixWorld(true)
  const centres: THREE_NS.Vector3[] = []
  wrapper.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (mesh.isMesh && isLens(mesh.material as THREE_NS.Material)) centres.push(new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()))
  })
  return centres
}

/** The turn that puts the lenses at the front of the model (+z, toward the gaze): a drawing may lie with its arms toward +z (open glasses) or behind (goggles and their strap). */
const lensesForward = (THREE: Three, model: THREE_NS.Object3D): THREE_NS.Matrix4 => {
  const still = new THREE.Matrix4()
  const centres = lensCentres(THREE, model, still)
  const lensZ = centres.reduce((sum, centre) => sum + centre.z, 0) / Math.max(1, centres.length)
  return lensZ < centreOf(THREE, modelBox(THREE, model, still)).z ? new THREE.Matrix4().makeRotationY(Math.PI) : still
}

/**
 * Glasses: turned so the lenses face forward and the arms run back from the face, and scaled so each lens is centred on its eye (`eye` is the middle of the face's two
 * eyes, `spread` the distance of each from it, both in the head's space); the lens plane stands `frontOffset` in front of the eyes. The arms are laid on the head by
 * `fitArmsToHead`.
 */
export const fitGlasses = (THREE: Three, model: THREE_NS.Object3D, eye: THREE_NS.Vector3, options: { readonly spread: number; readonly frontOffset: number }): THREE_NS.Object3D => {
  const basis = lensesForward(THREE, model)
  const centres = lensCentres(THREE, model, basis)
  const lens = new THREE.Vector3()
  for (const centre of centres) lens.add(centre.clone().divideScalar(centres.length))
  const scale = uniform(THREE, options.spread / Math.max(...centres.map((centre) => Math.abs(centre.x - lens.x))))
  return seatModel(THREE, model, { basis, scale }, () => new THREE.Vector3(eye.x - lens.x * scale.x, eye.y - lens.y * scale.y, eye.z + options.frontOffset - lens.z * scale.z))
}

/**
 * A glove lies with its fingers to +x, the back of the hand up and the thumb at +z. `hand` is the hand's box in the hand frame (x to the knuckles, y the back of the hand, the
 * thumb at -z); `host` carries that frame to the bone the glove rides. The glove is stretched to wrap the hand, its fingertips just past it.
 */
export const fitGlove = (THREE: Three, model: THREE_NS.Object3D, hand: THREE_NS.Box3, host?: THREE_NS.Matrix4): THREE_NS.Object3D => {
  const basis = new THREE.Matrix4().makeScale(1, 1, -1)
  const lying = sizeOf(THREE, modelBox(THREE, model, basis))
  const around = sizeOf(THREE, hand)
  const scale = new THREE.Vector3((around.x + 0.05) / lying.x, (around.y + 0.016) / lying.y, (around.z + 0.02) / lying.z)
  const middle = centreOf(THREE, hand)
  return seatModel(THREE, model, { basis, scale, ...(host ? { host } : {}) }, (box) => new THREE.Vector3(hand.max.x + 0.008 - box.max.x, middle.y - centreOf(THREE, box).y, middle.z - centreOf(THREE, box).z))
}

/** A bag stands upright; scale its height to `height` and seat its middle at `at`, its face to the body's back at `backZ` (the bag's front plane is its +z). */
export const fitBag = (THREE: Three, model: THREE_NS.Object3D, target: { readonly height: number; readonly x: number; readonly top: number; readonly backZ: number }): THREE_NS.Object3D => {
  const basis = new THREE.Matrix4().makeRotationY(Math.PI)
  const scale = uniform(THREE, target.height / sizeOf(THREE, modelBox(THREE, model, basis)).y)
  return seatModel(THREE, model, { basis, scale }, (box) => new THREE.Vector3(target.x - centreOf(THREE, box).x, target.top - box.max.y, target.backZ - box.max.z))
}
