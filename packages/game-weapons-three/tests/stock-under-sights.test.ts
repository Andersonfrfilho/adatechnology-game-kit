import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { WEAPONS } from '@adatechnology/game-weapons'

import { buildWeaponModelById, hasWeaponModel } from '../src'
import { sightLineOf } from '../src/models/sight-line'

// A shouldered gun is aimed with the cheek on its stock and the eye on the line of its sights: no part of the stock stands over that line, or the eye would have to be inside it
// (the M32's butt plate stood 3.4 cm over its collimator's line and filled the aimed view).

/** How far (m) a stock may reach over the line: float noise. */
const OVER = 1e-4

const STOCKED = WEAPONS.filter((def) => (def.action.kind === 'firearm' || def.action.kind === 'launcher') && hasWeaponModel(def.id))
  .map((def) => def.id)
  .filter((id) => (buildWeaponModelById(THREE, id, { worn: 'separate' })?.parts.stockMeshes?.length ?? 0) > 0)

describe('the stock under the sight line', () => {
  it('has stocked guns to check', () => expect(STOCKED.length).toBeGreaterThan(30))
  it.each(STOCKED)('%s: no part of the stock stands over the line the eye looks along', (id) => {
    const model = buildWeaponModelById(THREE, id, { worn: 'separate' })!
    new THREE.Group().add(model.root)
    const line = sightLineOf(THREE, model)
    model.root.updateMatrixWorld(true)
    let over = 0
    const point = new THREE.Vector3()
    for (const mesh of model.parts.stockMeshes ?? []) {
      const position = (mesh as THREE.Mesh).geometry?.getAttribute('position')
      if (!position) continue
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
        if (point.x >= line.front.x) continue
        over = Math.max(over, point.y - (line.front.y + line.slope * (line.front.x - point.x)))
      }
    }
    expect(over, `${id}: the stock stands ${(over * 100).toFixed(1)} cm over the sight line`).toBeLessThanOrEqual(OVER)
  })
})
