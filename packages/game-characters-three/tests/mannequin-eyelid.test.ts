import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The closed eyelid hides the whole eye (owner's print 46: in `blink_jaw` the pupils stayed as dark dots over the closed lids). The pupil stood 1.2 eye radii out of the eye's
 * centre and the lid's sphere was 1.12 radii, less inside its flat facets: the pupil came through the lid. Here, on every body of the row, with the lids closed and each eye
 * turned to every corner of its joint limits, every vertex of the eyeball and the pupil in front of the lid's rim lies inside the lid's facets by the §13 clearance (2 mm): the
 * facets' nearest plane to the lid's centre is measured on the drawn geometry, not taken from the formula that built it.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure
const CLEARANCE = 0.002

/** The nearest distance from the lid group's origin to the plane of any facet of its shell (in the lid group's frame). */
const facetDistance = (lid: THREE.Object3D): number => {
  const shell = lid.children[0] as THREE.Mesh
  shell.updateMatrix()
  const position = shell.geometry.getAttribute('position')
  const index = shell.geometry.getIndex()!
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const plane = new THREE.Plane()
  let nearest = Infinity
  for (let t = 0; t < index.count; t += 3) {
    a.fromBufferAttribute(position, index.getX(t)).applyMatrix4(shell.matrix)
    b.fromBufferAttribute(position, index.getX(t + 1)).applyMatrix4(shell.matrix)
    c.fromBufferAttribute(position, index.getX(t + 2)).applyMatrix4(shell.matrix)
    if (a.distanceTo(b) < 1e-9 || b.distanceTo(c) < 1e-9 || a.distanceTo(c) < 1e-9) continue
    plane.setFromCoplanarPoints(a, b, c)
    nearest = Math.min(nearest, Math.abs(plane.constant))
  }
  return nearest
}

describe('the closed eyelid covers the eye', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('on "%s", at every corner of the eye limits', (_, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const worst: string[] = []
    for (const side of ['L', 'R'] as const) {
      const i = skeleton.index.get(`eye${side}`)!
      const axes = skeleton.defs[i]!.axes
      const corners = axes.reduce<number[][]>((all, axis) => all.flatMap((values) => [axis.min.deg, 0, axis.max.deg].map((deg) => [...values, deg])), [[]])
      for (const corner of corners) {
        const pose = createPose(skeleton)
        corner.forEach((deg, n) => (pose[skeleton.slot[i]! + n] = deg))
        poseSkeleton(skeleton, pose, posed)
        mannequin.apply(posed)
        mannequin.setEyelids(1)
        mannequin.root.updateMatrixWorld(true)
        const lid = mannequin.root.getObjectByName(`lid${side}`)!
        const inside = facetDistance(lid)
        const toLid = lid.matrixWorld.clone().invert()
        const eye = mannequin.nodes.get(`eye${side}`)!
        const point = new THREE.Vector3()
        let reach = 0
        eye.traverse((object) => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          const position = mesh.geometry.getAttribute('position')
          for (let v = 0; v < position.count; v++) {
            point.fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(toLid)
            if (point.z >= 0) reach = Math.max(reach, point.length())
          }
        })
        if (reach + CLEARANCE > inside + 1e-6) worst.push(`eye${side} at ${corner.join('/')}: reaches ${(reach * 1000).toFixed(2)} mm, lid facets at ${(inside * 1000).toFixed(2)} mm`)
      }
    }
    expect(worst).toEqual([])
    mannequin.dispose()
  })
})
