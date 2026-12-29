import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { buildWeaponModelById, MODEL_ENTRIES } from '../src/models'
import { holdOfModel } from '../src/fx/hand-hold'

// The handle of a bolt action closes at the rear of the receiver, over the trigger, a few centimetres ahead of the pistol grip: the shooting hand works it without leaving the stock.
// Placed at the front of the receiver it was 13 to 31 cm ahead of the grip on the long actions (CheyTac M200 31 cm, MRAD 19, TRG 13), and the arm on the body could not reach it
// (the palm 26 cm off the handle in third person).

const WITHIN = { ahead: { min: 0.02, max: 0.08 } } as const

// Only a bolt action is worked by the shooting hand: the cocking handle of a self-loader (the AA-12's, on top, that stays still with the shot) has the same part name and is not one.
const BOLT_ACTIONS: ReadonlySet<string> = new Set(['bolt', 'boltmag'])
const ids = Object.keys(MODEL_ENTRIES).filter((id) => {
  const parts = buildWeaponModelById(THREE, id)?.parts
  return parts?.boltHandle !== undefined && BOLT_ACTIONS.has(parts.family)
})

describe('a bolt handle is where the shooting hand works it', () => {
  it('the catalogue has bolt actions', () => expect(ids.length).toBeGreaterThan(10))

  it.each(ids)('%s: the handle closes over the trigger, 2 to 8 cm ahead of the grip', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    model.root.updateWorldMatrix(true, true)
    const right = holdOfModel(THREE, model, 1).right
    expect(right).toBeTruthy()
    const grip = model.root.worldToLocal(right!.part.localToWorld(right!.offset.clone()))
    const handle = model.root.worldToLocal(model.parts.boltHandle!.getWorldPosition(new THREE.Vector3()))
    const ahead = handle.x - grip.x
    expect(ahead, `the handle is ${(ahead * 100).toFixed(1)} cm ahead of the grip`).toBeGreaterThanOrEqual(WITHIN.ahead.min)
    expect(ahead).toBeLessThanOrEqual(WITHIN.ahead.max)
  })
})
