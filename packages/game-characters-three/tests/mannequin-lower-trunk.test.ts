import { skeleton as pure } from '@adatechnology/game-characters'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from '../src/testing'

/**
 * The lower trunk (spec 027, the skin's lower trunk): the trunk, the pelvis and both upper thighs are ONE closed branching surface, skinned to the pelvis and both hips. On the built
 * mesh of every body of the row, at rest and at the listed hip poses and a sample of the walk and run cycles: one mesh, every edge in exactly two triangles with opposite directions
 * (closed and consistently oriented), no triangle crossing another, the thigh piece starting exactly on its crotch ring, and at the hips the back shows two gluteal masses with a
 * groove between them at least the declared depth.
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
/** Vertices around a thigh ring (the mannequin's). */
const THIGH_SEGMENTS = 48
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
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('is one closed, oriented, uncrossed mesh for "%s" at rest, at the hip poses and through the walk and run', (_id, body) => {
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
    const piece = pieces[0]!
    for (const [label, pose] of poses) {
      show(pose)
      const { points, triangles } = welded(piece)
      expect(openEdges(triangles), `${label}: edges not in exactly two opposite triangles`).toEqual([])
      expect(crossings(points, triangles), `${label}: crossing triangles`).toBe(0)
      // each thigh piece starts on its crotch ring: its first ring's vertices are vertices of the lower trunk (world positions)
      const lower = new Set(points.map((p) => {
        const w = p.clone().applyMatrix4(piece.matrixWorld)
        return `${Math.round(w.x * 1e5)},${Math.round(w.y * 1e5)},${Math.round(w.z * 1e5)}`
      }))
      for (const thigh of named(mannequin, 'skin:thigh')) {
        const position = thigh.geometry.getAttribute('position')
        let off = 0
        // the loft's first ring is its first THIGH_SEGMENTS vertices
        for (let v = 0; v < THIGH_SEGMENTS; v++) {
          const w = new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(thigh.matrixWorld)
          if (!lower.has(`${Math.round(w.x * 1e5)},${Math.round(w.y * 1e5)},${Math.round(w.z * 1e5)}`)) off++
        }
        expect(off, `${label}: ${thigh.parent?.name} thigh ring vertices off the lower trunk`).toBe(0)
      }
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
