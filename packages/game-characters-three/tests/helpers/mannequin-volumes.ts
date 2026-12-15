import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import { createMannequin } from '../../src/mannequin'
import type { Ring as LoftRing } from '../../src/mannequin/loft'
import { MANNEQUIN_ROW } from './mannequin-row'
import { floorVolume, jointFrame, meshVolume, objectFrame, pointsVolume, ringVolume } from './interpenetration'
import type { Body, Ring, Scene, Volume } from './interpenetration'

/** Volumes of the mannequin for the interpenetration harness (`interpenetration.ts`): the bones' sections, the drawn skin and the floor. */
export const ROW_BODIES: readonly Body[] = MANNEQUIN_ROW.map((body) => ({ id: body.id, skeleton: pure.buildSkeleton(pure.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })) }))
export const SEQUENCES = (skeleton: pure.Skeleton): readonly pure.DemoSequence[] => [...pure.DEMO_SEQUENCES, pure.jointSweeps(skeleton)]

const SIDES = [['L', 1], ['R', -1]] as const
export const LEG_PAIRS = [
  ['thighL', 'thighR'],
  ['thighL', 'shankR'],
  ['shankL', 'thighR'],
  ['shankL', 'shankR'],
] as const

/**
 * The legs of the pure skeleton as section stacks (level a, no drawing): each thigh in its hip's frame and each shank in its knee's, a ring at every station of the measures
 * (`sections.thigh` and `sections.shank`, breadth across the body, depth front-back) on the joint-to-joint line, the thigh's crotch station moved toward the midline by its `medial`.
 */
export const boneLegScene = (skeleton: pure.Skeleton, posed: pure.PosedSkeleton): Scene => {
  const s = skeleton.measures.sections
  const volumes: Volume[] = []
  for (const [side, sign] of SIDES) {
    for (const [limb, joint] of [['thigh', 'hip'], ['shank', 'knee']] as const) {
      const i = skeleton.index.get(`${joint}${side}`)!
      const e = [0, 1, 2].map((k) => skeleton.endOffset[i * 3 + k]!)
      const rings: Ring[] = pure.LIMB_STATION_IDS.map((st) => {
        const section = s[limb][st]
        return { y: section.at * e[1]!, breadth: section.breadth, depth: section.depth, cx: section.at * e[0]! - sign * (section.medial ?? 0), cz: section.at * e[2]! }
      })
      volumes.push(ringVolume(`${limb}${side}`, rings, jointFrame(posed, i)))
    }
  }
  return { volumes, apply: () => {}, dispose: () => {} }
}

/**
 * The drawn legs and the whole skin (level b): each thigh is the lower trunk's vertices of that thigh (`thighSide`) against the thigh ring stack in its hip's frame (mirrored for the right),
 * each shank and foot its own piece against its own rings; `skin` is every vertex of the skin and the joint pieces and `floor` the half-space under y = 0.
 */
export const skinScene = (skeleton: pure.Skeleton): Scene => {
  const mannequin = createMannequin(skeleton, { THREE })
  const volumes: Volume[] = []
  const skins: THREE.Mesh[] = []
  const drawn: THREE.Mesh[] = []
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.name.startsWith('skin:')) skins.push(mesh)
    if (mesh.isMesh && /^(skin|joint):/.test(mesh.name)) drawn.push(mesh)
  })
  const pelvis = skins.find((mesh) => mesh.name === 'skin:pelvis')!
  const thighRings = pelvis.userData.thighRings as readonly LoftRing[]
  const thighSide = (pelvis.userData.lowerTrunk as { thighSide: Int8Array }).thighSide
  for (const [side, sign] of SIDES) {
    const hip = mannequin.nodes.get(`hip${side}`)!
    volumes.push(meshVolume(THREE, `thigh${side}`, pelvis, thighRings.map((ring) => ({ ...ring, cx: sign * (ring.cx ?? 0) })), objectFrame(THREE, hip), (v) => thighSide[v] === sign))
    for (const [piece, joint] of [['shank', 'knee'], ['foot', 'ankle']] as const) {
      const mesh = skins.find((m) => m.name === `skin:${piece}` && m.parent?.name === `${joint}${side}`)!
      volumes.push(meshVolume(THREE, `${piece}${side}`, mesh, mesh.userData.rings as readonly LoftRing[], objectFrame(THREE, mesh)))
    }
  }
  volumes.push(pointsVolume(THREE, 'skin', drawn), floorVolume())
  return {
    volumes,
    apply: (posed) => {
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
    },
    dispose: () => mannequin.dispose(),
  }
}
