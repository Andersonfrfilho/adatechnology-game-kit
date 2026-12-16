/**
 * A tool held in one hand is worked by that hand: its targets say so (`HandTargets.working`). A left hand's one-hand hold said the right, and the body's trial of a left-handed
 * blow played the mirrored clip with the right-hander's commit: the hips and the chest turned the wrong way, and the decided machete chop landed above the head (strike sheets, 2026-12-09).
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { itemModels } from '@adatechnology/game-items-three'
import { MELEE_GRIPS } from '@adatechnology/game-weapons'

import { buildItemWeaponModel } from '../src/weapon-item-model'
import { createTargetsScratch, holdOfProp, oneHandAtBase, oneHandHold, targetsInto, targetsOf } from '../src/fx/hand-hold'

describe('a tool in one hand is worked by that hand', () => {
  const ids = Object.keys(MELEE_GRIPS).filter((id) => buildItemWeaponModel(THREE, { id }, itemModels) !== null)
  it('the grips have tools', () => expect(ids.length).toBeGreaterThan(10))
  for (const id of ids) {
    it(`${id}: in the right hand the right works it, in the left the left`, () => {
      const hold = holdOfProp(THREE, buildItemWeaponModel(THREE, { id }, itemModels)!, 'melee_blade', 1)
      const turn = new THREE.Quaternion()
      for (const hand of ['R', 'L'] as const) {
        for (const one of [oneHandHold(hold, hand), oneHandAtBase(hold, hand)]) {
          expect(targetsInto(one, turn, createTargetsScratch(THREE)).working, `${hand}: the hand on it`).toBe(hand)
          expect(targetsOf(THREE, one, turn, 0).working ?? 'R', `${hand}: the hand on it`).toBe(hand)
        }
      }
    })
  }
})
