import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import { maxTurningDegrees, profileOf, range } from './support/silhouette'

/**
 * The skin of the pelvis and the nape (spec 027, owner point: seen from the side the nape was square and there were no glutes, the waist-to-legs junction was a box). Pure
 * geometry on the built meshes, over every body of the row: the back contour at the buttock is behind the one at the waist by what the measures say, no corner sharper than a
 * declared turn at the nape and where the pelvis meets the thigh, no see-through gap at the crotch and the inguinal fold at rest and at hip flexion 90 degrees, and the two
 * gluteal masses have a cleft between them. Before the pelvis was its own loft the corners were 63 / 67 degrees (average man, pelvis back / nape back), 40 / 69 (woman), 50 / 69 (fullest man).
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } = pure
const STEP = 0.005
/** The sharpest turn between two consecutive 5 mm segments of a contour, degrees. */
const MAX_TURN_PELVIS = 50
const MAX_TURN_NAPE = 45
/** How far above the crotch the lowest probe from the front passes, metres (inside the skin of the lower belly, not in the gap between the thighs). */
const CROTCH_MARGIN = 0.005
/** Slack on the measured back-contour difference, metres. */
const SLACK = 0.005

const built = (body: (typeof MANNEQUIN_ROW)[number], hipFlexion = 0) => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  const pose = createPose(skeleton)
  if (hipFlexion) for (const side of ['hipL', 'hipR']) pose[poseSlot(skeleton, side, 'flexion')] = hipFlexion
  // the pelvis where the reference puts it (the probes are at the measures' heights): forward kinematics alone, not standing on the floor
  poseSkeleton(skeleton, pose, posed, false)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  return { skeleton, mannequin }
}
const skins = (mannequin: Mannequin): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && /^(skin:(pelvis|lumbar|thoracic|neck|thigh|shank)|cranium|jaw)$/.test(mesh.name)) found.push(mesh)
  })
  return found
}
const hits = (mannequin: Mannequin, origin: readonly [number, number, number], direction: readonly [number, number, number]): THREE.Intersection[] =>
  new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObjects(skins(mannequin), false)

describe('the chin and neck in profile', () => {
  it.each(MANNEQUIN_ROW.filter((body) => body.age >= 18).map((body) => [body.id, body] as const))(
    'raises the underside of the jaw toward the skull base on "%s"',
    (_id, body) => {
      const { mannequin, skeleton } = built(body)
      const head = mannequin.nodes.get('head')!
      const cranium = head.children.find((piece) => piece.name === 'cranium')!
      const rings = cranium.userData.rings as { y: number; cz: number; depth: number }[]
      const lowest = rings.reduce((a, b) => a.y < b.y ? a : b)
      const front = lowest.cz + lowest.depth / 2
      const heightAt = (z: number): number => {
        const start = head.localToWorld(new THREE.Vector3(0, lowest.y - 0.05, z))
        const ray = new THREE.Raycaster(start, new THREE.Vector3(0, 1, 0))
        const hit = ray.intersectObject(cranium)[0]!
        return head.worldToLocal(hit.point).y
      }
      expect(heightAt(-0.15 * skeleton.measures.headDepth) - heightAt(front - 0.005)).toBeGreaterThan(0.006)
      const chinHeight = head.localToWorld(new THREE.Vector3(0, lowest.y, 0)).y
      const chinProfile = profileOf(mannequin, [chinHeight + 0.001, chinHeight + 0.009])
      expect(chinProfile.front[1]! - chinProfile.front[0]!, 'the chin rounds underneath').toBeGreaterThan(0.006)
      // In the last centimetre under the jaw the throat used to turn back
      // by several millimetres, leaving a pointed lip in the side silhouette.
      const throat = profileOf(mannequin, [0.010, 0.007, 0.004, 0.001].map((drop) => chinHeight - drop)).front
      for (let i = 1; i < throat.length; i++) expect(throat[i]!).toBeGreaterThanOrEqual(throat[i - 1]! - 0.0005)
      mannequin.dispose()
    },
  )
})

describe('pelvis and nape skin', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('puts the back contour of "%s" at the buttock behind the one at the waist by the measured difference', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const { waist, hips } = skeleton.measures.sections.torso
    const profile = profileOf(mannequin, [waist.height, hips.height])
    expect(profile.back[0]! - profile.back[1]!).toBeGreaterThanOrEqual(hips.back! - waist.back! - SLACK)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('has no corner sharper than the declared turn at the nape and where the pelvis meets the thigh of "%s"', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const hipY = skeleton.reference[skeleton.index.get('hipL')! * 3 + 1]!
    const headY = skeleton.reference[skeleton.index.get('head')! * 3 + 1]!
    const nape = profileOf(mannequin, range(skeleton.measures.cervicaleHeight - 0.05, headY + 0.03, STEP))
    expect(maxTurningDegrees(nape.back, STEP), 'nape, back contour').toBeLessThanOrEqual(MAX_TURN_NAPE)
    const junction = profileOf(mannequin, range(hipY - 0.4 * skeleton.measures.thigh, hipY + 0.04, STEP))
    expect(maxTurningDegrees(junction.back, STEP), 'pelvis to thigh, back contour').toBeLessThanOrEqual(MAX_TURN_PELVIS)
    expect(maxTurningDegrees(junction.front, STEP), 'pelvis to thigh, front contour').toBeLessThanOrEqual(MAX_TURN_PELVIS)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.filter((body) => body.age >= 18).map((body) => [body.id, body] as const))(
    'continues the front and back of "%s" through the shoulders',
    (_id, body) => {
      const { skeleton, mannequin } = built(body)
      const { shoulders, neckBase } = skeleton.measures.sections.torso
      const halfSpan = (neckBase.height - shoulders.height) / 3
      const profile = profileOf(mannequin, range(shoulders.height - halfSpan, shoulders.height + halfSpan, STEP))
      expect(maxTurningDegrees(profile.front, STEP), 'chest to throat').toBeLessThanOrEqual(30)
      expect(maxTurningDegrees(profile.back, STEP), 'back to trapezius').toBeLessThanOrEqual(30)
      mannequin.dispose()
    },
  )

  it.each([0, 90])('leaves no gap at the crotch and the inguinal fold of any body at hip flexion %s degrees', (flexion) => {
    const missed: string[] = []
    for (const body of MANNEQUIN_ROW) {
      const { skeleton, mannequin } = built(body, flexion)
      const hipY = skeleton.reference[skeleton.index.get('hipL')! * 3 + 1]!
      const hipX = skeleton.reference[skeleton.index.get('hipL')! * 3]!
      // from below along the middle line, through the web between the thighs
      for (const z of [-0.03, -0.015, 0, 0.015, 0.03]) if (!hits(mannequin, [0, hipY - 0.6 * skeleton.measures.thigh, z], [0, 1, 0]).length) missed.push(`${body.id}: from below at z ${z}`)
      // from the front, level with the fold between the belly and the thighs, across the middle and the groin; the lowest probe stays above the body's own crotch (a child's crotch
      // is less than 6 cm under the hip joints: lower, the probe would pass between the thighs, where there is no skin to hit)
      const lowest = Math.max(-0.06, skeleton.measures.crotchHeight - hipY + CROTCH_MARGIN)
      for (const dy of [lowest, -0.03, 0, 0.03]) for (const x of [0, 0.5 * hipX, hipX]) if (!hits(mannequin, [x, hipY + dy, 1], [0, 0, -1]).length) missed.push(`${body.id}: from the front at ${dy} ${x.toFixed(3)}`)
      mannequin.dispose()
    }
    expect(missed).toEqual([])
  })

  it.each(MANNEQUIN_ROW.filter(body => body.age >= 18 && body.sex === 'female'))(
    'continues the gluteal groove past the split on $id',
    (body) => {
      const { skeleton, mannequin } = built(body)
      const { crotchHeight, sections } = skeleton.measures
      const hips = sections.torso.hips
      const y = hips.height - 0.4 * (hips.height - crotchHeight)
      const backAt = (x: number) => hits(mannequin, [x, y, -1], [0, 0, 1])[0]!.point.z
      for (const side of [-1, 1]) expect(backAt(0) - backAt(side * 0.055 * hips.breadth)).toBeGreaterThan(0.002)
      mannequin.dispose()
    },
  )

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('draws two gluteal masses on "%s": the back at the middle line is in front of the back over each mass', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const hipY = skeleton.reference[skeleton.index.get('hipL')! * 3 + 1]!
    // half a millimetre above the hip joint's ring: a ray along the ring's own height can pass exactly through a vertex and slip between its triangles
    const backAt = (x: number): number => hits(mannequin, [x, hipY + 0.0005, -1], [0, 0, 1])[0]!.point.z
    const mass = Math.min(...range(0.02, 0.1, 0.01).map(backAt))
    expect(backAt(0) - mass).toBeGreaterThanOrEqual(0.004)
    mannequin.dispose()
  })
})
