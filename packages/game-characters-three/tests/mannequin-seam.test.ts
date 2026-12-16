import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The seam between the lower trunk and the thoracic piece (the lowest ribs, at the thoracic joint): the lower trunk's top ring and the thoracic piece's bottom ring are the same ring
 * at rest, and in every frame of every demo sequence the two stay on one another, so no gap ever opens there (a gap shows the dark inside of the closed pieces). The lower trunk's
 * skin turns with the lumbar joint below the seam and with the thoracic joint at it, as the thoracic piece does: when thorax and lumbar turn differently (the run) the ring still follows
 * the thorax. Tolerance: 0.01 mm, the float32 resolution of the vertices at a metre from the origin (a vertex is stored in 32 bits, 1e-7 relative) with margin.
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure

const SEAM_TOLERANCE = 1e-5
/** Frames per sequence checked (evenly spaced over its duration, both ends included). */
const FRAMES = 24

const named = (root: THREE.Object3D, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}
const worldPoints = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const position = mesh.geometry.getAttribute('position')
  return Array.from({ length: position.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld))
}

describe('the seam between the lower trunk and the thoracic piece', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('never opens in any frame of any demo sequence for "%s"', (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const show = (pose: Float64Array): void => {
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
    }
    const lower = named(mannequin.root, 'skin:pelvis')
    const thoracic = named(mannequin.root, 'skin:thoracic')
    show(createPose(skeleton))
    const lowerAtRest = worldPoints(lower)
    const thoracicAtRest = worldPoints(thoracic)
    const top = Math.max(...lowerAtRest.map((p) => p.y))
    // the boundary: the lower trunk's vertices at its top, each with the thoracic piece's vertex at the same place at rest
    const pairs: [number, number][] = []
    lowerAtRest.forEach((p, v) => {
      if (p.y < top - 1e-6) return
      let best = -1
      let distance = Infinity
      thoracicAtRest.forEach((q, w) => {
        const d = p.distanceTo(q)
        if (d < distance) {
          distance = d
          best = w
        }
      })
      expect(distance, 'the two rings are one ring at rest').toBeLessThan(1e-6)
      pairs.push([v, best])
    })
    expect(pairs.length).toBeGreaterThanOrEqual(24)
    let gap = 0
    let where = ''
    for (const sequence of DEMO_SEQUENCES) {
      const compiled = compileSequence(skeleton, sequence)
      for (let f = 0; f <= FRAMES; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / FRAMES) * compiled.sequence.duration, pose)
        show(pose)
        const a = worldPoints(lower)
        const b = worldPoints(thoracic)
        for (const [v, w] of pairs) {
          const d = a[v]!.distanceTo(b[w]!)
          if (d > gap) {
            gap = d
            where = `${sequence.id} frame ${f} vertex ${v}`
          }
        }
      }
    }
    expect(gap, `the widest the seam opens (${where}), metres`).toBeLessThanOrEqual(SEAM_TOLERANCE)
    mannequin.dispose()
  })
})
