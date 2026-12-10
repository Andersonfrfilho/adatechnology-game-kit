import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { WEAPONS } from '@adatechnology/game-weapons'

import { holdOfModel } from '../src/fx/hand-hold'
import { VIEW_HOLD, placeInView, viewKindOf } from '../src/fx/view-hold'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { LENS_MATERIALS } from '../src/models/kit'
import { sightLineOf } from '../src/models/sight-line'
import type { WeaponModel } from '../src/models/types'

// Aimed in first person, the eye looks through the sights as through real ones: an optic is an open tube with its glass (the eye sees the target through the eyepiece and the
// objective, not a solid end), a rear aperture is a hole the eye looks through onto the front sight. Coordinator, 2026-12-06: the Carl Gustaf's and the RPG-7's eyepieces drew a
// black disc over the target, the AT4's pop-up rear sight a black block under it, the M4A1's optic a smaller disc. Checked for every gun aimed with an optic or a rear aperture;
// open (notch) iron sights are looked over, not through, and are left to aimed-lower-view.

/** The first-person layer's near plane (game-test-room `first-person-layer.ts`), metres. */
const NEAR_PLANE = 0.01
/** Far enough (metres) to be past the end of any gun: the target side. */
const TARGET_SIDE = 10
/** The guns whose real rear sight is an aperture (a peep), however the model draws it: the AT4's pop-up rear sight, the M72's rear flap. */
const REAR_APERTURES: ReadonlySet<string> = new Set(['at4', 'm72_law'])

const only = (process.env.THROUGH_SIGHTS_WEAPONS ?? '').split(',').filter(Boolean)
const isGlass = (mesh: THREE.Mesh): boolean => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((material) => LENS_MATERIALS.has(material))
const hasGlass = (model: WeaponModel): boolean => {
  let found = false
  model.root.traverseVisible((node) => void (found ||= (node as THREE.Mesh).isMesh && isGlass(node as THREE.Mesh)))
  return found
}

// every gun aimed down an optic or a rear aperture: not a bow, nor a gun carried at the hip or on its tripod, nor one held in each hand
const AIMED = WEAPONS.filter((def) => (def.action.kind === 'firearm' || def.action.kind === 'launcher') && hasWeaponModel(def.id) && (only.length === 0 || only.includes(def.id)))
  .map((def) => def.id)
  .filter((id) => {
    const model = buildWeaponModelById(THREE, id)
    if (!model || model.parts.family === 'bow') return false
    const kind = viewKindOf(model.parts, false)
    return (kind === 'long' || kind === 'launcher' || kind === 'handgun') && (hasGlass(model) || REAR_APERTURES.has(id))
  })

type Aimed = { readonly model: WeaponModel; readonly ray: THREE.Raycaster }

/** The gun aimed in first person as the viewmodel places it, and the ray from the eye through the middle of the view. */
function aim(id: string): Aimed {
  const model = buildWeaponModelById(THREE, id, { worn: 'separate' })!
  const box = new THREE.Box3().setFromObject(model.root)
  const camera = new THREE.PerspectiveCamera(72, 16 / 9, NEAR_PLANE, 100)
  camera.updateMatrixWorld(true)
  const hand = new THREE.Group()
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  hand.add(holder)
  holder.add(model.root)
  const hold = holdOfModel(THREE, model, 1)
  const kind = viewKindOf(model.parts, false)
  const sightLine = sightLineOf(THREE, model, VIEW_HOLD[kind].eye)
  placeInView({ THREE, hand, holder, camera, right: hold.right, box, kind, aim: 1, offset: new THREE.Vector3(), sightLine })
  hand.updateMatrixWorld(true)
  return { model, ray: new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), NEAR_PLANE, TARGET_SIDE) }
}

/** The meshes under `object`. */
const meshesOf = (object: THREE.Object3D | undefined): Set<THREE.Object3D> => {
  const meshes = new Set<THREE.Object3D>()
  object?.traverse((node) => void ((node as THREE.Mesh).isMesh && meshes.add(node)))
  return meshes
}

/** What the ray meets on its way to the target side that is not glass, nor the front sight it is aimed with (its post's top is on the line): which part and how far. */
function blockersOf({ model, ray }: Aimed): string[] {
  const sights = model.parts.sights ?? []
  const frontSight = hasGlass(model) ? new Set<THREE.Object3D>() : meshesOf(sights[sights.length - 1])
  return ray
    .intersectObject(model.root, true)
    .filter((hit) => (hit.object as THREE.Mesh).isMesh && !isGlass(hit.object as THREE.Mesh) && !frontSight.has(hit.object))
    .map((hit) => `${(hit.object as THREE.Mesh).geometry.type} at ${hit.distance.toFixed(3)} m`)
}

/** Whether the ray passes inside the rear sight (the aperture, else the rearmost sight block): through its hole, not over it. */
function throughRearSight({ model }: Aimed): boolean {
  const rear = model.parts.aperture ?? model.parts.sights?.[0]
  if (!rear) return false
  const box = new THREE.Box3().setFromObject(rear)
  return box.min.y < 0 && box.max.y > 0 && box.min.x < 0 && box.max.x > 0
}

describe('aimed in first person, the eye looks through the sights', () => {
  it('the catalogue has guns aimed through an optic or an aperture', () => {
    expect(AIMED.length).toBeGreaterThan(only.length > 0 ? 0 : 30)
  })

  it.each(AIMED)('%s: the ray through the middle of the view reaches the target side through glass only', (id) => {
    expect(blockersOf(aim(id))).toEqual([])
  })

  it.each(AIMED.filter((id) => REAR_APERTURES.has(id)))('%s: the eye looks through the rear aperture, not over it', (id) => {
    expect(throughRearSight(aim(id))).toBe(true)
  })
})
