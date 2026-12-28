import type * as THREE_NS from 'three'
import { WEAPONS } from '@adatechnology/game-weapons'
import { buildDrum } from './drum'
import type { AttachmentBuildContext, AttachmentModel, AttachmentModelBuilder } from './types'

const EXTENSION_FRACTION = 0.5
const MAGAZINE_LEAN = 0.08

/** The drum: the gallery's drum magazine in place of the magazine, in the frame of the magazine pivot so that it moves with the reload. */
/** The neck of a drum that goes into the well of a rifle: inside its walls, metres. */
const DRUM_NECK = 0.024

export const buildDrumMagazine: AttachmentModelBuilder = ({ kit, factoryMagazine }) => {
  const group = kit.group()
  buildDrum(kit, group, DRUM_NECK)
  return { object: group, hangsFrom: 'magazine', hides: factoryMagazine }
}

/** How much longer a handgun's magazine is for each round more, as a share of its length over its rounds: the 33-round one of a 17-round 9 mm is 21 cm against 12.7. */
const PER_ROUND = 0.7
/** How far the sleeve's neck goes into the grip and into the sleeve, metres. */
const NECK = 0.014
/** What a handgun's longer magazine adds under the floor plate of the one it has: a sleeve down the line of the well with a plate of its own, as long as its rounds take. */
const handgunExtension = ({ kit, model, factoryMagazine }: AttachmentBuildContext): AttachmentModel | null => {
  const { THREE, M, box } = kit
  const mag = model.parts.mag!
  mag.updateWorldMatrix(true, true)
  const inverse = mag.matrixWorld.clone().invert()
  const whole = new THREE.Box3(), one = new THREE.Box3()
  for (const piece of factoryMagazine) piece.traverse((object) => {
    const mesh = object as THREE_NS.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    whole.union(one.copy(mesh.geometry.boundingBox!).applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)))
  })
  const def = WEAPONS.find(({ id }) => id === model.id)
  const holds = def?.action.kind === 'firearm' ? def.action.magazine : 0
  const more = def?.mounts?.find(({ rounds }) => rounds)?.rounds
  if (whole.isEmpty()) return null
  const size = whole.getSize(new THREE.Vector3()), middle = whole.getCenter(new THREE.Vector3())
  const longer = size.y * PER_ROUND * (more && holds ? more / holds - 1 : EXTENSION_FRACTION)
  const plate = 0.006
  const group = kit.group()
  box(group, size.x - 0.0036, longer - plate + 0.002, size.z - 0.003, M.dark, middle.x, whole.min.y - (longer - plate) / 2 + 0.001, middle.z)
  // up inside the grip, where a plate that slopes leaves the sleeve's top in the open
  box(group, size.x - 0.0098, NECK * 2, size.z - 0.0062, M.dark, middle.x + 0.0008, whole.min.y, middle.z)
  box(group, size.x + 0.0012, plate, size.z + 0.0014, M.poly, middle.x, whole.min.y - longer + plate / 2, middle.z)
  return { object: group, hangsFrom: 'magazine' }
}

/** The extended magazine: a longer floor plate joined under the one the weapon has (+50% of the length of a box magazine; a handgun's by the rounds it holds). */
export const buildExtendedMagazine: AttachmentModelBuilder = (context) => {
  const { kit, model } = context
  if (model.parts.family === 'pistol' && model.parts.mag) return handgunExtension(context)
  const { M, box } = kit
  const length = Math.max(0.1, (model.parts.magDrop ?? 0.16) - 0.03)
  const extension = length * EXTENSION_FRACTION
  const group = kit.group()
  const lean = Math.sin(MAGAZINE_LEAN) * (length + extension / 2)
  box(group, 0.05, extension + 0.004, 0.024, M.dark, lean, -(Math.cos(MAGAZINE_LEAN) * (length + extension / 2)), 0, MAGAZINE_LEAN)
  box(group, 0.056, 0.007, 0.028, M.dark, lean + Math.sin(MAGAZINE_LEAN) * extension / 2, -(Math.cos(MAGAZINE_LEAN) * (length + extension)) - 0.003, 0)
  return { object: group, hangsFrom: 'magazine' }
}

/** The dual coupler: the magazine of the weapon copied beside it and strapped to it, so the second one is a short reach away. */
export const buildDualCoupler: AttachmentModelBuilder = ({ kit, factoryMagazine }) => {
  const { M, box } = kit
  const group = kit.group()
  const spare = kit.group()
  spare.position.set(0, 0, 0.032)
  for (const piece of factoryMagazine) spare.add(piece.clone(true))
  group.add(spare)
  box(group, 0.05, 0.012, 0.04, M.tape, 0, -0.03, 0.016)
  return { object: group, hangsFrom: 'magazine' }
}
