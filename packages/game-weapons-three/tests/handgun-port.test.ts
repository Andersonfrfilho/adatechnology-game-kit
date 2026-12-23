import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { arsenal } from './support/reload-room'

/**
 * The ejection port of a pistol is open on the right, where the case goes out (it was drawn open on the left, 2026-12-23), and hollow: with the slide back a finger's breadth the round is seen
 * whole in it, not sunk in metal nor behind a cut of the slide's flank that crossed the gun from side to side.
 */
const pistols = [...arsenal.weapons.values()].filter(({ id }) => hasWeaponModel(id)).map(({ id }) => ({ id, model: buildWeaponModelById(THREE, id)! })).filter(({ model }) => model.parts.family === 'pistol' && model.parts.slide && model.parts.chamber)
const TRACED = new Set(['glock_17', 'glock_18', 'glock_19', 'sig_sauer_p320', 'walther_p99', 'sig_sauer_p226', 'cz_75', 'makarov_pm', 'hk_usp', 'colt_m1911', 'desert_eagle_mark_xix', 'fn_five_seven', 'beretta_92fs'])
/** The top of its slide is cut away on both sides, as the real one's. */
const OPEN_TOP = new Set(['beretta_92fs'])
const OPEN = 0.018
const CASE = 0.0045

describe('the open ejection port', () => {
  it('the catalogue has the pistols', () => expect(pistols.filter(({ id }) => TRACED.has(id)).map(({ id }) => id).sort()).toEqual([...TRACED].sort()))
  it.each(pistols.filter(({ id }) => TRACED.has(id)))('$id: the way to the round is clear from above and to the right', ({ id, model }) => {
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
