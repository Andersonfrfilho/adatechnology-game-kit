
import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { ROW_BODIES, SEQUENCES } from './helpers/mannequin-volumes'

/** PR 0 experiment (virilha-desenho.md): one pass over the 9 row bodies x every demo sequence, writing JSONL to PR0_OUT. Not a guard. */

const QUARTER_TURN = 90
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
const turnedInside = (mesh: THREE.Mesh, rest: readonly THREE.Vector3[], where: number[][] = []): number => {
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
    const at = [origin.x, origin.y, origin.z]
    ray.set(origin, direction)
    let crossed = 0
    for (let u = 0; u < index.count / 3; u++) {
      if (ray.intersectTriangle(corner(u, 0, a), corner(u, 1, b), corner(u, 2, c), false, hit)) crossed++
    }
    if (crossed % 2 === 1) { inside++; where.push(at) }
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

it('where', () => {
  for (const id of ['child', 'full_f']) {
    const body = ROW_BODIES.find((b) => b.id === id)!
    const { skeleton } = body
    const mannequin = createMannequin(skeleton, { THREE })
    let pelvis!: THREE.Mesh
    let thoracic!: THREE.Mesh
    mannequin.root.traverse((o) => { if (o.name === 'skin:pelvis') pelvis = o as THREE.Mesh; if (o.name === 'skin:thoracic') thoracic = o as THREE.Mesh })
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const show = (): void => { pure.poseSkeleton(skeleton, pose, posed); mannequin.apply(posed); mannequin.root.updateMatrixWorld(true) }
    show()
    const rest = normalsOf(joinedTrunk(pelvis, thoracic))
    const crotchY = (pelvis.userData.lowerTrunk as { crotchY: number }).crotchY
    for (const [s, t] of [['legs', 6], ['walk', 0.4], ['run', 0], ['hip_turn', 7.4]] as const) {
      const compiled = pure.compileSequence(skeleton, SEQUENCES(skeleton).find((q) => q.id === s)!)
      pure.sampleSequence(compiled, t, pose)
      show()
      const where: number[][] = []
      turnedInside(joinedTrunk(pelvis, thoracic), rest, where)
      const r = (a: number[][], k: number): number[] => a.map((p) => p[k]!)
      const span = (k: number) => `${Math.min(...r(where, k)).toFixed(3)}..${Math.max(...r(where, k)).toFixed(3)}`
      console.log(`WHERE ${id} ${s} ${t}: ${where.length} inverted, x ${span(0)} y-crotch ${(Math.min(...r(where, 1)) - crotchY).toFixed(3)}..${(Math.max(...r(where, 1)) - crotchY).toFixed(3)} z ${span(2)}`)
    }
    mannequin.dispose()
  }
}, 3_600_000)
