import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { RING_SEGMENTS } from '../src/mannequin/loft'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The shoulder of the mannequin (owner's print of 2026-12-12: a loose blue ball on each shoulder and a band between the arm's top and the trunk). The humeral head, a sphere of the
 * shoulder joint's breadth (`sections.joints.shoulder`, never wider than the arm section under it) about the shoulder joint, lies inside the skin (the upper arm's or the trunk's) in
 * every frame of every demo sequence, so neither the joint nor the space round it shows; and the upper arm's skin goes into the trunk's in every frame, so no gap opens between them.
 * A point counts as inside a closed piece by the parity of a ray's crossings with its triangles. Tolerance, taken off the head's radius: the chord sag of the loft (a ring of
 * `RING_SEGMENTS` vertices lies inside its smooth outline by up to 1 - cos(pi / RING_SEGMENTS) of its radius), since the arm's dome touches the head at its apex and its facets
 * there lie that little inside it (0.2 mm on the adults).
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
/** Frames per sequence checked (evenly spaced over its duration, both ends included). */
const FRAMES = 12
/** Directions on the head's sphere: the 26 of a cube's faces, edges and corners. */
const DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new THREE.Vector3(x, y, z)))).filter((d) => d.lengthSq() > 0).map((d) => d.normalize())

type Solid = { readonly mesh: THREE.Mesh; readonly triangles: Float32Array; readonly box: THREE.Box3 }
const solidOf = (mesh: THREE.Mesh): Solid => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.getIndex()!
  const triangles = new Float32Array(index.count * 3)
  for (let k = 0; k < index.count; k++) {
    const v = index.getX(k)
    triangles.set([position.getX(v), position.getY(v), position.getZ(v)], k * 3)
  }
  mesh.geometry.computeBoundingBox()
  return { mesh, triangles, box: mesh.geometry.boundingBox!.clone() }
}
/** A ray direction off every axis, so it never runs along an edge of the lofts' rings. */
const RAY = new THREE.Vector3(1, 0.0123, 0.0071).normalize()
const local = new THREE.Vector3()
const inverse = new THREE.Matrix4()
const e1 = new THREE.Vector3()
const e2 = new THREE.Vector3()
const p = new THREE.Vector3()
const t = new THREE.Vector3()
const q = new THREE.Vector3()
/** Whether the world point is inside the closed piece: an odd number of crossings of the ray from it (Möller-Trumbore). */
const inside = (solid: Solid, world: THREE.Vector3, side: number): boolean => {
  local.copy(world).applyMatrix4(inverse.copy(solid.mesh.matrixWorld).invert())
  if (!solid.box.containsPoint(local)) return false
  const dir = RAY.clone().setX(RAY.x * side)
  const tri = solid.triangles
  let crossings = 0
  for (let k = 0; k < tri.length; k += 9) {
    e1.set(tri[k + 3]! - tri[k]!, tri[k + 4]! - tri[k + 1]!, tri[k + 5]! - tri[k + 2]!)
    e2.set(tri[k + 6]! - tri[k]!, tri[k + 7]! - tri[k + 1]!, tri[k + 8]! - tri[k + 2]!)
    p.crossVectors(dir, e2)
    const det = e1.dot(p)
    if (Math.abs(det) < 1e-14) continue
    t.set(local.x - tri[k]!, local.y - tri[k + 1]!, local.z - tri[k + 2]!)
    const u = t.dot(p) / det
    if (u < 0 || u > 1) continue
    q.crossVectors(t, e1)
    const v = dir.dot(q) / det
    if (v < 0 || u + v > 1) continue
    if (e2.dot(q) / det > 0) crossings++
  }
  return crossings % 2 === 1
}
const named = (root: THREE.Object3D, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}

describe('the shoulder of the mannequin', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps the humeral head inside the skin and the arm in the trunk in every frame of every demo sequence for "%s"', (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const S = skeleton.measures.sections
    const e = pure.extentsOf('upperArm', S.upperArm.proximal)
    const radius = Math.min(S.joints.shoulder, e.x, e.z) / 2
    const head = radius * Math.cos(Math.PI / RING_SEGMENTS)
    const trunk = solidOf(named(mannequin.root, 'skin:thoracic'))
    const sides = (['L', 'R'] as const).map((s) => {
      const node = mannequin.nodes.get(`shoulder${s}`)!
      const arm = solidOf(named(node, 'skin:upperArm'))
      const position = arm.mesh.geometry.getAttribute('position')
      return { s, side: s === 'L' ? 1 : -1, node, arm, vertices: Array.from({ length: position.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(position, v)) }
    })
    const exposed: string[] = []
    const apart: string[] = []
    const centre = new THREE.Vector3()
    const point = new THREE.Vector3()
    const check = (label: string, pose: Float64Array): void => {
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      for (const { s, side, node, arm, vertices } of sides) {
        node.getWorldPosition(centre)
        const out = DIRECTIONS.filter((d) => {
          point.copy(d).multiplyScalar(head).add(centre)
          return !inside(arm, point, side) && !inside(trunk, point, side)
        })
        if (out.length) exposed.push(`${label} ${s}: ${out.length} of ${DIRECTIONS.length} points of the head outside the skin`)
        const into = vertices.some((v) => inside(trunk, point.copy(v).applyMatrix4(arm.mesh.matrixWorld), side))
        if (!into) apart.push(`${label} ${s}`)
      }
    }
    check('rest', createPose(skeleton))
    for (const sequence of DEMO_SEQUENCES) {
      const compiled = compileSequence(skeleton, sequence)
      for (let f = 0; f <= FRAMES; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / FRAMES) * compiled.sequence.duration, pose)
        check(`${sequence.id} frame ${f}`, pose)
      }
    }
    expect(exposed.slice(0, 8), `${exposed.length} exposed`).toEqual([])
    expect(apart.slice(0, 8), `${apart.length} apart`).toEqual([])
    mannequin.dispose()
  })
})
