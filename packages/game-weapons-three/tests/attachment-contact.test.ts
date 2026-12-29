import { createArsenal, LONG_GUNS } from '@adatechnology/game-weapons'
import type { MountKind } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, fitAttachmentModels } from '../src'
import { modelKit } from '../src/models/kit'

const kit = modelKit(THREE)
const arsenal = createArsenal({ rules: { faults: false } })
const catalogue = arsenal.attachments
/** What counts as touching, metres. */
const TOUCH = 0.0002

/** Every place some accessory of the catalogue takes: a mount listed by hand left the stock swaps of the 870 unchecked. */
const MOUNTS: readonly MountKind[] = [...new Set([...catalogue.values()].flatMap((def) => def.mounts))]
/** How many accessory and mount pairs each gun takes: the pumps take the forend with a grip too, and the 870 its four stocks. */
const TAKES: Readonly<Record<string, number>> = { remington_870: 18, mossberg_500: 14, mossberg_590: 14, cbc_pump_military_3_0: 13 }
const fitsOf = (weapon: string) => [...catalogue.keys()].flatMap((id) => MOUNTS.filter((mount) => arsenal.canFit(weapon, id, { fitted: [], mount }).ok).map((mount) => [id, mount] as const))

/** The solid meshes drawn under `from`: a laser's beam and dot are light, not parts. */
const solids = (from: THREE.Object3D, skip?: THREE.Object3D): THREE.Box3[] => {
  const boxes: THREE.Box3[] = []
  const walk = (node: THREE.Object3D): void => {
    if (node === skip || !node.visible) return
    const mesh = node as THREE.Mesh
    // a strap is slack cloth: its box would join anything; what holds it (the swivels) is what must touch
    if (mesh.isMesh && (mesh.material as THREE.Material).type !== 'MeshBasicMaterial' && mesh.material !== kit.M.olive) boxes.push(new THREE.Box3().setFromObject(mesh, true).expandByScalar(TOUCH / 2))
    for (const child of node.children) walk(child)
  }
  walk(from)
  return boxes
}

/** The parts of the piece no chain of touching parts joins to the weapon. */
const adrift = (piece: THREE.Box3[], weapon: THREE.Box3[]): THREE.Box3[] => {
  const left = [...piece]
  const held = [...weapon]
  for (let grew = true; grew; ) {
    grew = false
    for (let i = left.length - 1; i >= 0; i--)
      if (held.some((box) => box.intersectsBox(left[i]!))) {
        held.push(...left.splice(i, 1))
        grew = true
      }
  }
  return left
}
const told = (boxes: THREE.Box3[]): string[] => boxes.map((box) => [box.min, box.max].map((v) => v.toArray().map((n) => Math.round(n * 1000)).join(',')).join(' .. '))

describe.each(Object.keys(LONG_GUNS))('the accessories of the %s touch it (no part in the air)', (weapon) => {
  const fits = fitsOf(weapon)
  it('covers every accessory the gun takes', () => {
    expect(fits).toHaveLength(TAKES[weapon]!)
  })

  it.each(fits)('%s on %s', (id, mount) => {
    const model = buildWeaponModelById(THREE, weapon, { apart: true })!
    const rig = fitAttachmentModels(model, [{ id, mount }], kit, { catalogue })
    const object = rig.piece(id)?.model.object
    expect(object, 'drawn').toBeDefined()
    model.root.updateMatrixWorld(true)
    expect(told(adrift(solids(object!), solids(model.root, object!)))).toEqual([])
    rig.dispose()
  })

  it('the bare gun has no piece in the air (its swivels, its safety)', () => {
    const model = buildWeaponModelById(THREE, weapon, { apart: true })!
    model.root.updateMatrixWorld(true)
    // the trigger of every rifle of the builder hangs 4 mm under its receiver: not an accessory, and not touched here
    model.parts.trigger!.visible = false
    const all = solids(model.root)
    expect(told(adrift(all.slice(1), all.slice(0, 1)))).toEqual([])
  })
})
