import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { holdOfModel, poseOf } from '../src/fx/hand-hold'
import { handWorkOf } from '../src/fx/hand-work'

// Where a hand goes to work a part is on the gun, not in the air: the anchor of every work lies inside the box of the model (a hand's width of room around it) at rest. An anchor above the
// head of a gun puts the arm straight up overhead.

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const ROOM = 0.1

const ids = [...arsenal.weapons.values()].filter((def) => hasWeaponModel(def.id)).map((def) => def.id)

describe('the hands work the gun where it is', () => {
  it.each(ids)('%s: every anchor of the hands lies on the gun, within a hand\'s width of its box', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    const hold = holdOfModel(THREE, model, 1)
    const works = handWorkOf(THREE, model, id, hold.right)
    model.root.updateWorldMatrix(true, true)
    const box = new THREE.Box3().setFromObject(model.root).expandByScalar(ROOM)
    const rootQuaternion = model.root.getWorldQuaternion(new THREE.Quaternion())
    for (const work of works) {
      const at = new THREE.Vector3(...poseOf(work.anchor, rootQuaternion).position)
      expect(box.containsPoint(at), `${work.hand} hand ${work.id} on ${work.anchor.part.name}: ${at.toArray().map((v) => v.toFixed(2)).join(',')} outside ${box.min.toArray().map((v) => v.toFixed(2))}..${box.max.toArray().map((v) => v.toFixed(2))}`).toBe(true)
    }
    for (const anchor of [hold.right, hold.left, hold.leftMagazine]) {
      if (!anchor) continue
      const at = new THREE.Vector3(...poseOf(anchor, rootQuaternion).position)
      expect(box.containsPoint(at), `a grip at ${at.toArray().map((v) => v.toFixed(2)).join(',')}`).toBe(true)
    }
  })
})
