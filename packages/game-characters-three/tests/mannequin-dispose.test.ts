import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * `dispose()` releases what the mannequin put on the GPU (CLAUDE.md §8): every geometry and every material of every piece (skin, joints, face, hair, the reading layers, the bones) fires
 * its `dispose`, after a pose and with hair and every layer on (the pieces made after the build: the strands, the trails), and the root leaves its parent.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton } = pure

describe('mannequin dispose', () => {
  it('releases every geometry and material it made and leaves the scene', () => {
    const body = MANNEQUIN_ROW.find((b) => b.id === 'average_f')!
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE, hair: 'long_loose' })
    mannequin.setHair('ponytail')
    mannequin.setLevel('skeleton')
    mannequin.setLayers({ axes: true, centreOfMass: true, support: true, trails: true })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    const scene = new THREE.Scene()
    scene.add(mannequin.root)
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    mannequin.root.traverse((object) => {
      const drawn = object as THREE.Mesh
      if (drawn.geometry) geometries.add(drawn.geometry)
      if (drawn.material) for (const material of Array.isArray(drawn.material) ? drawn.material : [drawn.material]) materials.add(material)
    })
    expect(geometries.size).toBeGreaterThan(50)
    const released = new Set<unknown>()
    for (const geometry of geometries) geometry.addEventListener('dispose', () => released.add(geometry))
    for (const material of materials) material.addEventListener('dispose', () => released.add(material))
    mannequin.dispose()
    expect([...geometries].filter((g) => !released.has(g)).length, 'geometries not released').toBe(0)
    expect([...materials].filter((m) => !released.has(m)).map((m) => m.type), 'materials not released').toEqual([])
    expect(mannequin.root.parent).toBeNull()
    expect(scene.children).not.toContain(mannequin.root)
  })
})
