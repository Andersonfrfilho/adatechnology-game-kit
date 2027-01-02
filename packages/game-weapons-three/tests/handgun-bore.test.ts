import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { arsenal } from './support/reload-room'
import { seenColour } from './support/seen-colour'

/** The mouth of the barrel is a hole: the Desert Eagle's block of a barrel closed it 0.8 mm in (2026-12-23), and whatever stands across the bore of any other handgun is seen as plainly. */
const handguns = [...arsenal.weapons.values()]
  .filter(({ id }) => hasWeaponModel(id))
  .map(({ id }) => ({ id, model: buildWeaponModelById(THREE, id)! }))
  .filter(({ model }) => model.parts.family === 'pistol' || model.parts.family === 'revolver')
const DEEP = 0.009
/** Around the axis, well inside the narrowest bore (a 5.7 mm's). */
const RING = 0.0018
const AROUND = 8

describe('the mouth of a handgun', () => {
  it('the catalogue has the handguns', () => expect(handguns.length).toBeGreaterThanOrEqual(20))
  it.each(handguns)('$id: open, with the dark of the bore at its bottom', ({ model }) => {
    const { root, parts } = model
    root.updateMatrixWorld(true)
    const mark = parts.muzzle!.getWorldPosition(new THREE.Vector3())
    const ray = new THREE.Raycaster(), back = new THREE.Vector3(-1, 0, 0)
    const hitFrom = (up: number, right: number): THREE.Intersection | undefined => {
      ray.set(mark.clone().add(new THREE.Vector3(0.05, up, right)), back)
      return ray.intersectObject(root, true).find(({ object }) => object.visible)
    }
    // the lip: the front of the metal around the hole, found by going out from the axis
    let lip = -Infinity
    for (let out = 0.003; out < 0.012; out += 0.0005) for (let i = 0; i < AROUND; i++) {
      const turn = (i / AROUND) * Math.PI * 2
      lip = Math.max(lip, hitFrom(Math.sin(turn) * out, Math.cos(turn) * out)?.point.x ?? -Infinity)
    }
    const depths = [[0, 0], ...Array.from({ length: AROUND }, (_, i) => [Math.sin(((i + 0.37) / AROUND) * Math.PI * 2) * RING, Math.cos(((i + 0.37) / AROUND) * Math.PI * 2) * RING])].map(([up, right]) => {
      const hit = hitFrom(up!, right!)
      return hit ? lip - hit.point.x : Infinity
    })
    const seen = hitFrom(0, 0)
    expect(Math.min(...depths), 'metres down the bore').toBeGreaterThan(DEEP)
    expect(seenColour(seen!), 'the colour at its bottom').toBeLessThan(0x101010)
    // the wall: met from the side a couple of millimetres in, it is darker than the metal of the mouth and lighter than the bottom
    ray.set(new THREE.Vector3(lip - 0.0025, mark.y, mark.z), new THREE.Vector3(0, 1, 0))
    const wall = ray.intersectObject(root, true).find(({ object }) => object.visible)!
    expect(seenColour(wall), 'the wall in the shade').toBeLessThan(0x505050)
    expect(seenColour(wall), 'the wall, seen apart from the bottom').toBeGreaterThan(0x101010)
  })
})
