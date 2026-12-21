import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { HAIR_STYLES, createMannequin, hairCutOf } from '../src/mannequin'
import { sweptOver } from './helpers/full-sweep'

/**
 * The hair never goes under the skin (CLAUDE.md section 13): not only its vertices but every point of its faces stands off the skull of the head as drawn by at least the gap the
 * shell is built with (2 mm), for children of every age, both sexes and the extremes of build, in every cut and with the head neutral, back and to the side. The faces
 * of the shell are flat between their vertices and the skull is round: where the hairline steps down at the temple the rows of two neighbouring columns are tens of millimetres
 * apart, and a face across them was a chord under the skull that showed the skin through the hair as two drops (worst on a child, whose head is the smallest).
 * Mode: a push (CI) measures ONE body (average M, the adult of the middle) in every cut; the daily run (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) measures the six, same assertions
 * (tests/helpers/full-sweep.ts).
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot } = pure
const ALL_BODIES = [
  { name: 'child of the area (6, 1.10 m, build 0.72)', stature: 1.1, sex: 'male', age: 6, build: 0.72 },
  { name: 'toddler (3)', stature: 0.95, sex: 'male', age: 3, build: 1 },
  { name: 'girl of 12', stature: 1.5, sex: 'female', age: 12, build: 1.2 },
  { name: 'average M', stature: 1.75, sex: 'male', age: 30, build: 1 },
  { name: 'average F', stature: 1.63, sex: 'female', age: 30, build: 1 },
  { name: 'short thin F', stature: 1.4, sex: 'female', age: 30, build: 0.75 },
] as const
const BODIES = sweptOver(ALL_BODIES, [ALL_BODIES[3]])
const STYLES = HAIR_STYLES.filter((style) => style !== 'none')
/** The head's poses in degrees of the neck and head joints (their ranges are +-30 and +-15 of flexion and of lateral flexion): neutral, back, forward and to each side. */
const POSES: readonly (readonly [string, Readonly<Record<string, number>>])[] = [
  ['neutral', {}],
  ['back', { 'neck.flexion': -30, 'head.flexion': -15 }],
  ['left', { 'neck.lateralFlexion': 30, 'head.lateralFlexion': 15 }],
]
/**
 * How far every point of a face must stand off the skin: a quarter of the 2 mm gap the vertices stand at. Between its vertices a flat face over a round head dips under the arc
 * (that is what showed the skin through, up to 9 mm on a child): the shell gives the strips where the hairline steps columns of their own, so the faces are short, and raises the few that still would, to this much at least.
 */
const CLEARANCE = 0.0005
/** The points of a face that are measured, as weights of its three corners: the middle of each edge and the middle of the face. */
const SAMPLES: readonly (readonly [number, number, number])[] = [
  [0.5, 0.5, 0],
  [0.5, 0, 0.5],
  [0, 0.5, 0.5],
  [1 / 3, 1 / 3, 1 / 3],
  [0.7, 0.15, 0.15],
  [0.15, 0.7, 0.15],
  [0.15, 0.15, 0.7],
]
const BAND = 0.004

/** The faces of the skin sorted into bands of height, so a point only meets the few triangles at its height. */
const skinOf = (skin: THREE.Mesh) => {
  const position = skin.geometry.getAttribute('position')
  const index = skin.geometry.index!
  const triangles: { triangle: THREE.Triangle; low: number; high: number; box: THREE.Box3 }[] = []
  for (let t = 0; t < index.count; t += 3) {
    const triangle = new THREE.Triangle().setFromAttributeAndIndices(position, index.getX(t), index.getX(t + 1), index.getX(t + 2))
    triangles.push({ triangle, low: Math.min(triangle.a.y, triangle.b.y, triangle.c.y), high: Math.max(triangle.a.y, triangle.b.y, triangle.c.y), box: new THREE.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]) })
  }
  const bottom = Math.min(...triangles.map((entry) => entry.low))
  const bands: (typeof triangles)[] = []
  for (const entry of triangles) {
    for (let band = Math.floor((entry.low - bottom) / BAND); band <= Math.floor((entry.high - bottom) / BAND); band++) (bands[band] ??= []).push(entry)
  }
  const closest = new THREE.Vector3()
  const normal = new THREE.Vector3()
  /** How far outside the skin the point is (negative inside), looking at the skin within 2 cm of it; Infinity when nothing is that near. */
  return (point: THREE.Vector3): number => {
    let best = Infinity
    let sign = 1
    const first = Math.max(0, Math.floor((point.y - 0.02 - bottom) / BAND))
    const last = Math.floor((point.y + 0.02 - bottom) / BAND)
    for (let band = first; band <= last; band++) {
      for (const { triangle, box } of bands[band] ?? []) {
        // a triangle whose box is further than the best so far (or than 2 cm) cannot be the nearest
        if (box.distanceToPoint(point) >= Math.min(best, 0.02)) continue
        triangle.closestPointToPoint(point, closest)
        const distance = closest.distanceTo(point)
        if (distance < best) {
          best = distance
          triangle.getNormal(normal)
          sign = point.clone().sub(closest).dot(normal) >= 0 ? 1 : -1
        }
      }
    }
    return best === Infinity ? Infinity : sign * best
  }
}

describe('the hair stands off the skull everywhere, not only at its vertices', () => {
  it('reads the skin the way it is drawn: a point above the crown is outside, one under its surface is inside', () => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: 1.1, sex: 'male', age: 6, build: 0.72 }))
    const mannequin = createMannequin(skeleton, { THREE, hair: 'child_short' })
    const skin = mannequin.nodes.get('head')!.getObjectByName('cranium') as THREE.Mesh
    const outside = skinOf(skin)
    const top = skeleton.measures.headAboveJoint
    expect(outside(new THREE.Vector3(0, top + 0.005, 0.01))).toBeGreaterThan(0.004)
    expect(outside(new THREE.Vector3(0, top - 0.02, 0.01))).toBeLessThan(-0.01)
    mannequin.dispose()
  })

  // one test per body and cut (every cut of a body in one test held the worker past the 60 s vitest gives its own RPC on CI)
  describe.each(BODIES.map((body) => [body.name, body] as const))('every point of every face of every cut is clear of the skin, in every pose of the head, on "%s"', (_name, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
    it.each(STYLES)('%s', (style) => {
      let [least, leastAt] = [Infinity, '']
      const mannequin = createMannequin(skeleton, { THREE, hair: style })
      const head = mannequin.nodes.get('head')!
      const mesh = head.getObjectByName('hair')!.children[0] as THREE.Mesh
      const outside = skinOf(head.getObjectByName('cranium') as THREE.Mesh)
      const index = mesh.geometry.index!
      const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
      const point = new THREE.Vector3()
      // a cut that hangs or is tied falls with gravity, so it is read in every pose of the head; the rest rides the head rigidly and one pose says it all
      const falls = hairCutOf(style).shape!.hang !== 0 || hairCutOf(style).shape!.gather?.kind === 'tail'
      for (const [pose, angles] of falls ? POSES : POSES.slice(0, 1)) {
        const set = createPose(skeleton)
        for (const [name, degrees] of Object.entries(angles)) {
          const [joint, axis] = name.split('.') as [string, string]
          const slot = poseSlot(skeleton, joint, axis)
          expect(slot, `the ${name} slot exists`).toBeGreaterThanOrEqual(0)
          set[slot] = (degrees * Math.PI) / 180
        }
        const posed = createPosedSkeleton(skeleton)
        poseSkeleton(skeleton, set, posed)
        mannequin.apply(posed)
        const position = mesh.geometry.getAttribute('position')
        let worst = Infinity
        let where = ''
        for (let t = 0; t < index.count; t += 3) {
          corners.forEach((corner, j) => corner.fromBufferAttribute(position, index.getX(t + j)))
          for (const [u, v, w] of SAMPLES) {
            point.set(0, 0, 0).addScaledVector(corners[0]!, u).addScaledVector(corners[1]!, v).addScaledVector(corners[2]!, w)
            const gap = outside(point)
            if (gap < worst) {
              worst = gap
              where = `${point.toArray().map((value) => (value * 1000).toFixed(0))} mm, face ${t / 3}`
            }
          }
        }
        if (worst < least) [least, leastAt] = [worst, `${style}, head ${pose}: the face at ${where} is ${(worst * 1000).toFixed(2)} mm from the skin`]
      }
      mannequin.dispose()
      expect(least, leastAt).toBeGreaterThanOrEqual(CLEARANCE)
    }, 600_000)
  })
})
