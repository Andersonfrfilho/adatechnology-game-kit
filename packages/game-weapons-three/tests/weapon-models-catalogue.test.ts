import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { WEAPONS } from '@adatechnology/game-weapons'
import type { WeaponDef } from '@adatechnology/game-weapons'
import { buildWeaponModelById, hasWeaponModel } from '../src'

/** What a weapon with no gallery model is instead, by the kind of its action: the reason it may go without one. */
const NO_MODEL_REASON: Readonly<Record<string, string>> = {
  hand: 'the body itself, nothing in the hand',
  melee: 'a blade or a club: the low-poly prop of its category (props.ts)',
  throwable: 'a grenade or a charge: its own throwable model',
  heat: 'a torch: the low-poly prop of its category',
  tool: 'a hand tool: the low-poly prop of its category',
  extinguisher: 'an extinguisher: the low-poly prop of its category',
}
const NO_MODEL_IDS: Readonly<Record<string, string>> = { lighter: 'a pocket lighter: the low-poly prop of its category' }

/** Models that are not the length the table gives, and why (the table measures the weapon, the model also draws what is loaded in it). */
const LENGTH_EXCEPTIONS: Readonly<Record<string, string>> = {
  rpg_7: 'the table gives the tube; the model also draws the grenade that sticks out of the muzzle',
  m2_flamethrower: 'the table gives the wand; the model also draws the tank and the hose (the flamethrower is reviewed on its own)',
}

const reasonOf = (def: WeaponDef): string | undefined => NO_MODEL_IDS[def.id] ?? NO_MODEL_REASON[def.action.kind]

/** The longest side of the model: a bow is long along its limbs, a gun along its barrel. */
const spanOf = (id: string): number => {
  const model = buildWeaponModelById(THREE, id)!
  const size = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3())
  return Math.max(size.x, size.y, size.z)
}

describe('every weapon a player can hold has a model, or a documented reason', () => {
  it.each(WEAPONS.map((def) => def.id))('%s', (id) => {
    const def = WEAPONS.find((weapon) => weapon.id === id)!
    if (hasWeaponModel(id)) return
    expect(reasonOf(def), `${id} (${def.action.kind}) has no model and no reason: draw it in data/models.json or document it`).toBeDefined()
  })
})

describe('a weapon is held at its real size: the model is as long as the table says', () => {
  const sized = WEAPONS.filter((def) => hasWeaponModel(def.id) && def.dimensions && !LENGTH_EXCEPTIONS[def.id])
  it.each(sized.map((def) => def.id))('%s', (id) => {
    const length = WEAPONS.find((weapon) => weapon.id === id)!.dimensions!.length
    const span = spanOf(id)
    expect(span / length, `${id}: model ${span.toFixed(3)} m, table ${length} m`).toBeGreaterThan(0.85)
    expect(span / length).toBeLessThan(1.15)
  })
})
