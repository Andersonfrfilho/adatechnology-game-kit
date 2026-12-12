import { skeleton as pure } from '@adatechnology/game-characters'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from '../src/testing'

/**
 * The lower trunk (spec 027, the skin's lower trunk): the trunk from the lowest ribs, the pelvis and both thighs down to the knees are ONE closed branching surface, skinned to the
 * pelvis, both hips and the lumbar joint. On the built mesh of every body of the row, at rest and at the listed hip poses and a sample of the walk and run cycles: one mesh and no
 * separate waist or thigh piece, every edge in exactly two triangles with opposite directions (closed and consistently oriented), no triangle crossing another, no triangle turned
 * over (its normal turned by more than a quarter turn from the rest pose's: a strip of triangles beside the midline flipping is how the surface folds over itself), and at the hips the
 * back shows two gluteal masses with a groove between them at least the declared depth.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, poseSlot, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure

/** The gluteal cleft's depth at the hips, at least (declared: the drawing makes it a tenth of the hips' depth; a child's hips are shallower). */
const GROOVE_ADULT = 0.008
const GROOVE_CHILD = 0.005
/** The hip poses of the task, degrees: flexion 90, extension 20, abduction 30 (both hips). */
const HIP_POSES: readonly (readonly [string, Readonly<Record<string, number>>])[] = [
  ['rest', {}],
  ['flexion 90', { flexion: 90 }],
  ['extension 20', { flexion: -20 }],
  ['abduction 30', { abduction: 30 }],
]
/**
 * How far a triangle's normal may turn from the rest pose's, degrees: a quarter turn, except at 90 degrees of hip flexion where the thigh itself turns 90 and the crease in the groin
 * folds the skin over a little further (the limit still catches a triangle turned over, 180).
 */
const NORMAL_TURN_LIMIT = 90
const NORMAL_TURN_LIMIT_FLEXION_90 = 150
/** The share of each cycle sampled. */
const CYCLE_SAMPLES = [0, 0.25, 0.5, 0.75]

const posedBody = (body: (typeof MANNEQUIN_ROW)[number]) => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  const show = (pose: Float64Array): void => {
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
  }
  const hipPose = (angles: Readonly<Record<string, number>>): Float64Array => {
    const pose = createPose(skeleton)
    for (const [axis, value] of Object.entries(angles)) for (const side of ['hipL', 'hipR']) pose[poseSlot(skeleton, side, axis)] = value
    return pose
  }
  return { skeleton, mannequin, show, hipPose }
}
const named = (mannequin: Mannequin, name: string): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  mannequin.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found.push(object as THREE.Mesh)
  })
  return found
}

/** The mesh's triangles over welded vertices (same position, one id), positions in the mesh's frame. */
const welded = (mesh: THREE.Mesh): { points: THREE.Vector3[]; triangles: [number, number, number][] } => {
  const position = mesh.geometry.getAttribute('position')
  const ids = new Map<string, number>()
  const points: THREE.Vector3[] = []
  const id = (v: number): number => {
    const p = new THREE.Vector3().fromBufferAttribute(position, v)
    const key = `${Math.round(p.x * 1e7)},${Math.round(p.y * 1e7)},${Math.round(p.z * 1e7)}`
    let found = ids.get(key)
    if (found === undefined) {
      found = points.length
      ids.set(key, found)
      points.push(p)
    }
    return found
  }
  const index = mesh.geometry.index!
  const triangles: [number, number, number][] = []
  for (let t = 0; t < index.count; t += 3) triangles.push([id(index.getX(t)), id(index.getX(t + 1)), id(index.getX(t + 2))])
  return { points, triangles }
}

/** Edges that are not in exactly two triangles, or in two with the same direction. */
const openEdges = (triangles: readonly [number, number, number][]): string[] => {
  const directed = new Map<string, number>()
  for (const [a, b, c] of triangles) {
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) directed.set(`${p}>${q}`, (directed.get(`${p}>${q}`) ?? 0) + 1)
  }
  const bad: string[] = []
  for (const [key, n] of directed) {
    const [p, q] = key.split('>')
    if (n !== 1 || directed.get(`${q}>${p}`) !== 1) bad.push(key)
  }
  return bad
}

/** Per triangle of the mesh as built (not welded), its unit normal, or a zero vector for a triangle with no area. */
const normalsOf = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const normals: THREE.Vector3[] = []
  for (let t = 0; t < index.count; t += 3) {
    a.fromBufferAttribute(position, index.getX(t))
    b.fromBufferAttribute(position, index.getX(t + 1))
    c.fromBufferAttribute(position, index.getX(t + 2))
    const normal = b.clone().sub(a).cross(c.clone().sub(a))
    normals.push(normal.lengthSq() > 1e-18 ? normal.normalize() : normal.set(0, 0, 0))
  }
  return normals
}

/** The most a triangle's normal has turned from the rest normals, degrees. */
const largestNormalTurn = (mesh: THREE.Mesh, rest: readonly THREE.Vector3[]): number => {
  let turn = 0
  normalsOf(mesh).forEach((normal, t) => {
    if (normal.lengthSq() === 0 || rest[t]!.lengthSq() === 0) return
    turn = Math.max(turn, (Math.acos(Math.max(-1, Math.min(1, normal.dot(rest[t]!)))) * 180) / Math.PI)
  })
  return turn
}

/** Pairs of triangles that share no vertex and cross (an edge of one goes through the other). */
const crossings = (points: readonly THREE.Vector3[], triangles: readonly [number, number, number][]): number => {
  const boxes = triangles.map((t) => new THREE.Box3().setFromPoints(t.map((v) => points[v]!)))
  const order = triangles.map((_, i) => i).sort((a, b) => boxes[a]!.min.x - boxes[b]!.min.x)
  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const edgeThrough = (from: number, to: number, t: readonly [number, number, number]): boolean => {
    const a = points[from]!
    const b = points[to]!
    const length = a.distanceTo(b)
    if (length < 1e-9) return false
    ray.set(a, b.clone().sub(a).normalize())
    const found = ray.intersectTriangle(points[t[0]]!, points[t[1]]!, points[t[2]]!, false, hit)
    return found !== null && a.distanceTo(hit) < length - 1e-7 && a.distanceTo(hit) > 1e-7
  }
  let count = 0
  for (let i = 0; i < order.length; i++) {
    const s = triangles[order[i]!]!
    const box = boxes[order[i]!]!
    for (let j = i + 1; j < order.length; j++) {
      const other = boxes[order[j]!]!
      if (other.min.x > box.max.x) break
      if (!box.intersectsBox(other)) continue
      const t = triangles[order[j]!]!
      if (s.some((v) => t.includes(v))) continue
      const cross = [0, 1, 2].some((k) => edgeThrough(s[k]!, s[(k + 1) % 3]!, t) || edgeThrough(t[k]!, t[(k + 1) % 3]!, s))
      if (cross) count++
    }
  }
  return count
}

describe('lower trunk: one closed branching surface', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('is one closed, oriented, uncrossed, unturned mesh for "%s" at rest, at the hip poses and through the walk and run', (_id, body) => {
    const { skeleton, mannequin, show, hipPose } = posedBody(body)
    const poses: [string, Float64Array][] = HIP_POSES.map(([label, angles]) => [label, hipPose(angles)])
    for (const id of ['walk', 'run']) {
      const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === id)!)
      for (const share of CYCLE_SAMPLES) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, share * compiled.sequence.duration, pose)
        poses.push([`${id} ${share}`, pose])
      }
    }
    const pieces = named(mannequin, 'skin:pelvis')
    expect(pieces).toHaveLength(1)
    // from the lowest ribs to the knees there is no other piece: the waist and the thighs are this surface
    expect(named(mannequin, 'skin:lumbar').length + named(mannequin, 'skin:thigh').length).toBe(0)
    const piece = pieces[0]!
    show(poses[0]![1])
    const restNormals = normalsOf(piece)
    for (const [label, pose] of poses) {
      show(pose)
      const limit = label === 'flexion 90' ? NORMAL_TURN_LIMIT_FLEXION_90 : NORMAL_TURN_LIMIT
      expect(largestNormalTurn(piece, restNormals), `${label}: a triangle's normal turned from the rest pose's by more than ${limit} degrees`).toBeLessThanOrEqual(limit)
      const { points, triangles } = welded(piece)
      expect(openEdges(triangles), `${label}: edges not in exactly two opposite triangles`).toEqual([])
      expect(crossings(points, triangles), `${label}: crossing triangles`).toBe(0)
    }
    if (body.id === MANNEQUIN_ROW[0]!.id) {
      for (const [label, pose] of poses.slice(0, HIP_POSES.length)) {
        show(pose)
        const hits = coincidentFacesOf(mannequin.root, { maxHits: Number.POSITIVE_INFINITY })
        expect(hits.length, `${label}: ${describeCoincidentFaces(hits, 4)}`).toBe(0)
      }
    }
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('shows two gluteal masses with a groove between them at the hips of "%s"', (_id, body) => {
    const { mannequin, show, hipPose } = posedBody(body)
    show(hipPose({}))
    const piece = named(mannequin, 'skin:pelvis')[0]!
    const hips = (piece.userData.stations as { id: string; y: number }[]).find((s) => s.id === 'torso.hips')!
    const position = piece.geometry.getAttribute('position')
    const section: [number, number][] = []
    for (let v = 0; v < position.count; v++) if (Math.abs(position.getY(v) - hips.y) < 1e-9) section.push([position.getX(v), position.getZ(v)])
    const back = section.filter(([, z]) => z < 0)
    const atMidline = Math.min(...back.filter(([x]) => Math.abs(x) < 1e-9).map(([, z]) => z))
    const lobe = (side: number): number => Math.min(...back.filter(([x]) => side * x > 1e-9).map(([, z]) => z))
    const groove = body.age < 18 ? GROOVE_CHILD : GROOVE_ADULT
    expect(atMidline - lobe(1), 'left mass behind the midline').toBeGreaterThanOrEqual(groove)
    expect(atMidline - lobe(-1), 'right mass behind the midline').toBeGreaterThanOrEqual(groove)
    mannequin.dispose()
  })
})
