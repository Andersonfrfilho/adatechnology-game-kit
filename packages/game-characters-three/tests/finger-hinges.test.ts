import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/** A finger bent round a grip showed its section's edge as a white sliver on the flat ends of its hinge pins: the section must stay between them, whatever the bend. */
const { bodyMeasuresOf, buildSkeleton } = pure
const FINGER_HINGE = /^joint:(thumb|index|middle|ring|little)/

describe('a finger stays between the ends of its hinge pins', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s"', (_id, body) => {
    const mannequin = createMannequin(buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })), { THREE })
    let checked = 0
    mannequin.root.traverse((pin) => {
      const joint = pin.userData.joint as { kind: string; diameter: number; length: number } | undefined
      if (joint?.kind !== 'hinge' || !FINGER_HINGE.test(pin.name)) return
      const node = pin.parent!
      const along = new THREE.Vector3(0, 1, 0).applyQuaternion(pin.quaternion)
      for (const skin of node.children as THREE.Mesh[]) {
        if (!skin.name.startsWith('skin:')) continue
        const at = skin.geometry.getAttribute('position')
        for (let i = 0; i < at.count; i++) {
          const point = new THREE.Vector3().fromBufferAttribute(at, i)
          // the part the pin can hide: farther along, the finger has nothing over it
          const across = Math.abs(point.dot(along))
          if (Math.sqrt(Math.max(0, point.lengthSq() - across * across)) > joint.diameter / 2) continue
          checked++
          expect(across, `${node.name} ${pin.name}`).toBeLessThan(joint.length / 2)
        }
      }
    })
    expect(checked).toBeGreaterThan(0)
    mannequin.dispose()
  })
})
