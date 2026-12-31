import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { loadAnatomy } from '../src/mannequin/anatomy/load'
import { bakedMannequinOf } from '../src/mannequin-gpu'
import { woundGeometry } from '../src/runtime/wound-anatomy'

const BUILDS = [['male', 1.78, 1], ['female', 1.62, 1], ['female', 1.7, 1.25], ['male', 1.7, 0.85]] as const

/** The ground was seen through the body between two ribs: behind the hole of an open chest there is flesh, whoever it is. (From well to a side one looks past it: what stood out there is gone.) */
describe('an open chest', () => {
  it.each(BUILDS)('is closed behind: %s, %f m, build %f', async (sex, stature, build) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 35, build }))
    const skin = bakedMannequinOf(THREE, skeleton, {}).baked.geometry
    const chest = new THREE.Vector3().fromArray(skeleton.reference, skeleton.index.get('thoracic')! * 3)
    const inside = new THREE.Mesh(woundGeometry(THREE, skeleton, await loadAnatomy(), 'thoracic', skin), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    inside.position.copy(chest)
    inside.updateMatrixWorld()
    const [place, opening, normal] = [skin.getAttribute('position'), skin.getAttribute('gStump'), skin.getAttribute('normal')]
    const ray = new THREE.Raycaster()
    let looked = 0
    for (let v = 0; v < place.count; v++) {
      if (opening.getW(v) !== 2 || opening.getZ(v) <= 0.015 || Math.hypot(opening.getX(v), opening.getY(v)) > 0.95) continue
      const at = new THREE.Vector3().fromBufferAttribute(place, v)
      for (const [aside, up] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]] as const) {
        const way = new THREE.Vector3(aside, up, -1).normalize()
        // from outside only: skin that faces away is not looked through
        if (new THREE.Vector3().fromBufferAttribute(normal, v).dot(way) > -0.25) continue
        ray.set(at.clone().addScaledVector(way, -0.002), way)
        expect(ray.intersectObject(inside).length, `at ${at.toArray().map((n) => n.toFixed(3)).join(' ')}, looking ${aside} ${up}`).toBeGreaterThan(0)
        looked++
      }
    }
    expect(looked).toBeGreaterThan(100)
  })
})
