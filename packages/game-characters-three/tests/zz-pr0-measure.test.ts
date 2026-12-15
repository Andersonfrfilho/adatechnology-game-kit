import { appendFileSync, writeFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Ring as LoftRing } from '../src/mannequin/loft'
import { floorVolume, meshVolume, objectFrame, pointsVolume } from './helpers/interpenetration'
import type { Volume } from './helpers/interpenetration'
import { LEG_PAIRS, ROW_BODIES, SEQUENCES } from './helpers/mannequin-volumes'

/** PR 0 experiment (virilha-desenho.md): one pass over the 9 row bodies x every demo sequence, writing JSONL to PR0_OUT. Not a guard. */
const OUT = process.env.PR0_OUT ?? '/tmp/pr0.jsonl'
const RATE = 10
const MESH_RATE = 5
const MESH_SEQUENCES = new Set(['walk', 'run', 'legs', 'sweep_all', 'hip_turn', 'side_split', 'touch_toes'])
const QUARTER_TURN = 90
const SIDES = [['L', 1], ['R', -1]] as const
const LIMB = (id: string): pure.LimbId => (id.startsWith('thigh') ? 'thigh' : 'shank')
const joinedTrunk = (lower: THREE.Mesh, thoracic: THREE.Mesh): THREE.Mesh => {
  const seam = (lower.userData.rings as { outline: unknown[] }[])[0]!.outline.length
  const into = lower.matrixWorld.clone().invert().multiply(thoracic.matrixWorld)
  const a = lower.geometry.getAttribute('position')
  const b = thoracic.geometry.getAttribute('position')
  const positions = Array.from(a.array as Float32Array)
  const p = new THREE.Vector3()
  for (let v = 0; v < b.count; v++) {
    p.fromBufferAttribute(b, v).applyMatrix4(into)
    positions.push(p.x, p.y, p.z)
  }
  const index = Array.from({ length: lower.geometry.index!.count }, (_, i) => lower.geometry.index!.getX(i))
  for (let i = 0; i < thoracic.geometry.index!.count; i++) {
    const v = thoracic.geometry.index!.getX(i)
    index.push(v < seam ? v : a.count + v)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  return new THREE.Mesh(geometry)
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

/** The triangles whose normal has turned by more than a quarter turn from the rest normals and that face into the body: the point just off the triangle along its normal is inside the closed surface (a ray from it crosses the surface an odd number of times). */
const turnedInside = (mesh: THREE.Mesh, rest: readonly THREE.Vector3[]): number => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const corner = (t: number, k: number, into: THREE.Vector3): THREE.Vector3 => into.fromBufferAttribute(position, index.getX(t * 3 + k))
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const hit = new THREE.Vector3()
  const ray = new THREE.Ray()
  // a direction no edge of the mesh lies along
  const direction = new THREE.Vector3(0.267, 0.534, 0.802).normalize()
  let inside = 0
  normalsOf(mesh).forEach((normal, t) => {
    if (normal.lengthSq() === 0 || rest[t]!.lengthSq() === 0) return
    if ((Math.acos(Math.max(-1, Math.min(1, normal.dot(rest[t]!)))) * 180) / Math.PI <= QUARTER_TURN) return
    const origin = corner(t, 0, a).add(corner(t, 1, b)).add(corner(t, 2, c)).multiplyScalar(1 / 3).addScaledVector(normal, 1e-4)
    ray.set(origin, direction)
    let crossed = 0
    for (let u = 0; u < index.count / 3; u++) {
      if (ray.intersectTriangle(corner(u, 0, a), corner(u, 1, b), corner(u, 2, c), false, hit)) crossed++
    }
    if (crossed % 2 === 1) inside++
  })
  return inside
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

const only = process.env.PR0_BODIES?.split(',')
describe('PR 0 measure', () => {
  it('measures', () => {
    writeFileSync(OUT, '')
    for (const body of ROW_BODIES.filter((b) => !only || only.includes(b.id))) {
      const { skeleton } = body
      const mannequin = createMannequin(skeleton, { THREE })
      const skins: THREE.Mesh[] = []
      const drawn: THREE.Mesh[] = []
      mannequin.root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.isMesh && mesh.name.startsWith('skin:')) skins.push(mesh)
        if (mesh.isMesh && /^(skin|joint):/.test(mesh.name)) drawn.push(mesh)
      })
      const pelvis = skins.find((mesh) => mesh.name === 'skin:pelvis')!
      const thoracic = skins.find((mesh) => mesh.name === 'skin:thoracic')!
      const thighRings = pelvis.userData.thighRings as readonly LoftRing[]
      const thighSide = (pelvis.userData.lowerTrunk as { thighSide: Int8Array }).thighSide
      const volumes: Volume[] = []
      for (const [side, sign] of SIDES) {
        const hip = mannequin.nodes.get(`hip${side}`)!
        volumes.push(meshVolume(THREE, `thigh${side}`, pelvis, thighRings.map((ring) => ({ ...ring, cx: sign * (ring.cx ?? 0) })), objectFrame(THREE, hip), (v) => thighSide[v] === sign))
        for (const [piece, joint] of [['shank', 'knee'], ['foot', 'ankle']] as const) {
          const mesh = skins.find((m) => m.name === `skin:${piece}` && m.parent?.name === `${joint}${side}`)!
          volumes.push(meshVolume(THREE, `${piece}${side}`, mesh, mesh.userData.rings as readonly LoftRing[], objectFrame(THREE, mesh)))
        }
      }
      volumes.push(pointsVolume(THREE, 'skin', drawn), floorVolume())
      const byId = new Map(volumes.map((v) => [v.id, v]))
      const pairs: (readonly [string, string])[] = [...LEG_PAIRS, ['footL', 'footR'], ['shankL', 'footR'], ['footL', 'shankR'], ['skin', 'floor']]
      const tolerance = (pair: readonly [string, string]): number => (pair[1] === 'floor' ? 1e-6 : pure.limbContactPressOf(skeleton.measures, LIMB(pair[0].startsWith('foot') ? 'shank' : pair[0]), LIMB(pair[1].startsWith('foot') ? 'shank' : pair[1])))
      const deepest = (a: Volume, b: Volume): number => {
        let worst = 0
        a.points((x, y, z) => {
          const d = b.depthAt(x, y, z)
          if (d > worst) worst = d
        })
        return worst
      }
      const posed = pure.createPosedSkeleton(skeleton)
      const pose = pure.createPose(skeleton)
      const show = (): void => {
        pure.poseSkeleton(skeleton, pose, posed)
        mannequin.apply(posed)
        mannequin.root.updateMatrixWorld(true)
      }
      show()
      // the thigh rings at the stations, rest order by angle about their centroid
      const position = pelvis.geometry.getAttribute('position')
      const stations = (pelvis.userData.stations as { id: string; y: number; side?: number }[]).filter((s) => s.side)
      const loops = stations.map((s) => {
        const vs: number[] = []
        for (let v = 0; v < position.count; v++) if (thighSide[v] === s.side && Math.abs(position.getY(v) - s.y) < 1e-5) vs.push(v)
        const cx = vs.reduce((a, v) => a + position.getX(v), 0) / vs.length
        const cz = vs.reduce((a, v) => a + position.getZ(v), 0) / vs.length
        const radius = vs.reduce((a, v) => a + Math.hypot(position.getX(v) - cx, position.getZ(v) - cz), 0) / vs.length
        const ring = vs.filter((v) => Math.hypot(position.getX(v) - cx, position.getZ(v) - cz) > 0.3 * radius).sort((a, b) => Math.atan2(position.getZ(a) - cz, position.getX(a) - cx) - Math.atan2(position.getZ(b) - cz, position.getX(b) - cx))
        return { id: `${s.id}${s.side === 1 ? 'L' : 'R'}`, ring }
      })
      const perimeter = (ring: readonly number[]): number => {
        let sum = 0
        for (let k = 0; k < ring.length; k++) {
          const a = ring[k]!
          const b = ring[(k + 1) % ring.length]!
          sum += Math.hypot(position.getX(a) - position.getX(b), position.getY(a) - position.getY(b), position.getZ(a) - position.getZ(b))
        }
        return sum
      }
      const restPerimeter = loops.map((l) => perimeter(l.ring))
      const restNormals = normalsOf(joinedTrunk(pelvis, thoracic))
      const seqs = process.env.PR0_SEQS?.split(',')
      for (const source of SEQUENCES(skeleton).filter((q) => !seqs || seqs.includes(q.id))) {
        const compiled = pure.compileSequence(skeleton, source)
        const samples = Math.ceil(source.duration * RATE)
        const rows: unknown[] = []
        const fin: Record<string, { worst: number; t: number; label: string }> = Object.fromEntries(loops.map((l) => [l.id, { worst: 0, t: 0, label: '' }]))
        let inverted = { worst: 0, t: 0, label: '' }
        let crossed = { worst: 0, t: 0, label: '' }
        for (let s = 0; s <= samples; s++) {
          const t = Math.min(source.duration, s / RATE)
          if (process.env.PR0_TIMES && !process.env.PR0_TIMES.split(',').map(Number).includes(t)) continue
          const { label } = pure.sampleSequence(compiled, t, pose)
          show()
          for (const pair of pairs) {
            const a = byId.get(pair[0])!
            const b = byId.get(pair[1])!
            const depth = Math.max(deepest(a, b), deepest(b, a))
            if (depth > tolerance(pair)) rows.push({ t, label, pair: `${pair[0]} x ${pair[1]}`, depth })
          }
          loops.forEach((l, i) => {
            const d = perimeter(l.ring) - restPerimeter[i]!
            if (Math.abs(d) > Math.abs(fin[l.id]!.worst)) fin[l.id] = { worst: d, t, label }
          })
          if (MESH_SEQUENCES.has(source.id) && s % (RATE / MESH_RATE) === 0) {
            const trunk = joinedTrunk(pelvis, thoracic)
            const n = turnedInside(trunk, restNormals)
            if (n > inverted.worst) inverted = { worst: n, t, label }
            const { points, triangles } = welded(trunk)
            const c = crossings(points, triangles)
            if (c > crossed.worst) crossed = { worst: c, t, label }
            trunk.geometry.dispose()
          }
        }
        appendFileSync(OUT, `${JSON.stringify({ body: body.id, sequence: source.id, rows, fin, inverted, crossed })}\n`)
      }
      mannequin.dispose()
    }
  }, 7_200_000)
})
