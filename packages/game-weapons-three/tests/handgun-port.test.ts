import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { arsenal } from './support/reload-room'

/**
 * The ejection port of a pistol is open on the right, where the case goes out (it was drawn open on the left, 2026-12-23), and hollow: with the slide back a finger's breadth the round is seen
 * whole in it, not sunk in metal nor behind a cut of the slide's flank that crossed the gun from side to side.
 */
const pistols = [...arsenal.weapons.values()].filter(({ id }) => hasWeaponModel(id)).map(({ id }) => ({ id, model: buildWeaponModelById(THREE, id)! })).filter(({ model }) => model.parts.family === 'pistol' && model.parts.slide && model.parts.chamber)
/** Drawn before the pistols were traced off photographs, with the port only marked: off the menu or no maker's gun. Only shrinks; a new pistol is not one of them. */
const ONLY_MARKED = new Set(['pistol_9mm', 'pistol_45', 'pistol_22', 'taurus_g2c', 'taurus_ts9', 'taurus_pt100', 'taurus_th380'])
const open = pistols.filter(({ id }) => !ONLY_MARKED.has(id))
/** The top of its slide is cut away on both sides, as the real one's. */
const OPEN_TOP = new Set(['beretta_92fs'])
const OPEN = 0.018
const CASE = 0.0045

describe('the open ejection port', () => {
  it('the catalogue has the pistols', () => expect(open.length).toBeGreaterThanOrEqual(13))
  it.each(open)('$id: the way to the round is clear from above and to the right', ({ id, model }) => {
    const { root, parts } = model
    parts.slide!.position.x -= OPEN
    if (parts.hood) parts.hood.visible = false
    root.updateMatrixWorld(true)
    const chamber = parts.chamber!.getWorldPosition(new THREE.Vector3())
    const ray = new THREE.Raycaster()
    const blockedFrom = (up: number, right: number): boolean => {
      const way = new THREE.Vector3(0, up, right).normalize()
      return [0.35, 0.5, 0.65].some((share) => {
        const at = chamber.clone().add(new THREE.Vector3(-OPEN * share, 0, 0))
        ray.set(at.clone().addScaledVector(way, 0.08), way.clone().negate())
        const hit = ray.intersectObject(root, true).find(({ object }) => object.visible)
        return hit !== undefined && hit.distance < 0.08 - CASE
      })
    }
    expect(blockedFrom(1, 0), 'from above').toBe(false)
    expect(blockedFrom(1, 0.6), 'from above on the right').toBe(false)
    if (!OPEN_TOP.has(id)) expect(blockedFrom(0.1, -1), 'the left side is whole').toBe(true)
    parts.slide!.position.x += OPEN
  })
})
