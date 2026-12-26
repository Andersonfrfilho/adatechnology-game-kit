import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The mouth's cavity stays behind the face (owner's print dono-boca-preta.png, 2026-12-15: two black blocks at the corners of the mouth, wider than the lips, at rest). The cavity
 * (head.ts, `drawCavity`) was fitted inside the head's analytic profile while the skin had been drawn back over the cheeks and the corners (the nose and cheeks of the GPT session):
 * the dark stood out of the skin. Here, on every body of the row, shut and with the jaw open to its habitual maximum and half of it, a ray from in front at each vertex of the
 * cavity meets the face's skin (the cranium, which carries the lips' slit) at least `CLEARANCE` in front of the vertex, or first meets the inside of the head (the vertex is
 * seen through the parted lips, which is what the cavity is for). The cavity's walls are sewn to the lips' edges (owner, 2026-12-25): a vertex that rests on the skin's slit may lie
 * on the skin there, and nowhere else, as long as it stays within `SEWN` of the edge it is sewn to; every other vertex keeps the clearance.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure
/** The cavity's own clearance (head.ts CAVITY_CLEARANCE) less the facets' chord (a vertex of the loft lies on the surface, its triangles up to about this inside it). */
const CLEARANCE = 0.001
/** How far a sewn vertex may be from the lips' edge it goes with. */
const SEWN = 0.00001
/** The jaw's habitual maximum (joints.json, `jaw.opening` max, 33 degrees) and half of it. */
const OPENINGS = [0, (16.5 * Math.PI) / 180, (33 * Math.PI) / 180] as const

const skeletonOf = (id: string) => {
  const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}

/** The vertices of the cavity that rest on the lips' slit, each with the skin's vertices it may lie on (the two edges, one vertex at the corners). */
const sewnTo = (skin: THREE.Mesh, cavity: THREE.Mesh): ReadonlyMap<number, readonly number[]> => {
  const keyOf = (x: number, y: number, z: number): string => [x, y, z].map((c) => Math.round(c * 1e6)).join()
  const rest = skin.geometry.getAttribute('position')
  const edges = new Map<string, number[]>()
  for (const { at } of skin.geometry.userData.slit as readonly { readonly at: readonly [number, number, number] }[]) edges.set(keyOf(...at), [])
  for (let v = 0; v < rest.count; v++) edges.get(keyOf(rest.getX(v), rest.getY(v), rest.getZ(v)))?.push(v)
  const own = cavity.geometry.getAttribute('position')
  const sewn = new Map<number, readonly number[]>()
  for (let v = 0; v < own.count; v++) {
    const at = edges.get(keyOf(own.getX(v), own.getY(v), own.getZ(v)))
    if (at) sewn.set(v, at)
  }
  return sewn
}

/** The worst place where the cavity stands in front of the skin, or less than the clearance behind it (positive: how far out), in the head node's frame. */
const worstOf = (skin: THREE.Mesh, cavity: THREE.Mesh, sewn: ReadonlyMap<number, readonly number[]>): { readonly out: number; readonly at: readonly [number, number, number] } => {
  const face = new THREE.Mesh(skin.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  face.position.copy(skin.position)
  face.quaternion.copy(skin.quaternion)
  face.updateMatrixWorld(true)
  const position = cavity.geometry.getAttribute('position')
  const point = new THREE.Vector3()
  const edge = new THREE.Vector3()
  const edges = skin.geometry.getAttribute('position')
  const ray = new THREE.Raycaster()
  let worst = { out: -Infinity, at: [0, 0, 0] as [number, number, number] }
  for (let v = 0; v < position.count; v++) {
    point.fromBufferAttribute(position, v).applyMatrix4(cavity.matrix)
    if (sewn.get(v)?.some((e) => edge.fromBufferAttribute(edges, e).applyMatrix4(skin.matrix).distanceTo(point) <= SEWN)) continue
    ray.set(new THREE.Vector3(point.x, point.y, point.z + 1), new THREE.Vector3(0, 0, -1))
    const hit = ray.intersectObject(face, false)[0]
    // no skin in front, or the first skin met faces away (the inside of the head behind the parted lips): the vertex is seen through the mouth, as it should
    if (!hit?.face || hit.face.normal.clone().applyQuaternion(face.quaternion).z <= 0) continue
    const out = point.z - (hit.point.z - CLEARANCE)
    if (out > worst.out) worst = { out, at: [point.x, point.y, point.z] }
  }
  return worst
}

describe('the mouth\'s cavity stays behind the face', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id] as const))('on "%s", shut and with the jaw open', (id) => {
    const skeleton = skeletonOf(id)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const pose = createPose(skeleton)
    const jaw = skeleton.slot[skeleton.index.get('jaw')!]!
    const head = mannequin.nodes.get('head')!
    const skin = head.getObjectByName('cranium') as THREE.Mesh
    const cavity = head.getObjectByName('mouth') as THREE.Mesh
    expect(skin && cavity, 'the head has its skin and its mouth').toBeTruthy()
    const sewn = sewnTo(skin, cavity)
    expect(sewn.size, 'the cavity is sewn to the lips').toBeGreaterThan(6)
    const found: string[] = []
    for (const opening of OPENINGS) {
      pose[jaw] = opening
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      skin.updateMatrix()
      cavity.updateMatrix()
      const worst = worstOf(skin, cavity, sewn)
      if (worst.out > 0) found.push(`jaw ${((opening * 180) / Math.PI).toFixed(1)} deg: ${(worst.out * 1000).toFixed(1)} mm out at (${worst.at.map((c) => (c * 1000).toFixed(0)).join(', ')}) mm`)
    }
    mannequin.dispose()
    expect(found).toEqual([])
  })
})
