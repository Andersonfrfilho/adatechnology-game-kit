import { createArsenal } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModel } from '../src'
import { haftHalf } from '../src/fx/hand-hold'
import { handModelOf } from '../src/hand-model'

/**
 * A throwable is held as every hand weapon is: its long axis along x, so the fist closes round its body (a bottle's girth), not across its length. The gallery draws an explosive
 * standing on its base (y up); a molotov held that way had the fist closed round a line across the bottle, beside the neck, the fingers in the air (10.20).
 */
const arsenal = createArsenal()
const throwables = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'throwable')

describe('a throwable in the hand (10.20)', () => {
  it('lies along x and the fist closes round its real girth at the handle', () => {
    expect(throwables.length).toBeGreaterThan(0)
    const wrong: string[] = []
    for (const def of throwables) {
      const model = handModelOf(THREE, buildWeaponModel(THREE, def))
      const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
      const handle = model.getObjectByName('handle')
      if (!handle) {
        wrong.push(`${def.id}: no handle`)
        continue
      }
      const half = haftHalf(THREE, model, handle.position, new THREE.Vector3(0, 1, 0))
      const girth = size.y / 2
      if (size.x + 1e-6 < Math.max(size.y, size.z)) wrong.push(`${def.id}: long axis not x (${size.x.toFixed(3)} x ${size.y.toFixed(3)} x ${size.z.toFixed(3)})`)
      if (half === null || half > girth + 0.001) wrong.push(`${def.id}: fist round ${half === null ? 'nothing' : `${(half * 1000).toFixed(0)} mm`}, body ${(girth * 1000).toFixed(0)} mm across`)
    }
    expect(wrong).toEqual([])
  })
})
