import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import { createMannequin } from '../../src/mannequin'
import type { Mannequin } from '../../src/mannequin'
import type { MANNEQUIN_ROW } from '../../src/testing'

/** What the shading guards of the lower trunk read: a built body, posed, and its skin meshes by name. */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure

export type RowBody = (typeof MANNEQUIN_ROW)[number]

export const posedAt = (body: RowBody) => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  const show = (pose: Float64Array): void => {
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
  }
  return { skeleton, mannequin, show, rest: () => createPose(skeleton) }
}

export const namedMesh = (mannequin: Mannequin, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  mannequin.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}
