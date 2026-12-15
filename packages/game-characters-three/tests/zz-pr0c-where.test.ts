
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
const crossings = (points: readonly THREE.Vector3[], triangles: readonly [number, number, number][], found: number[][] = []): number => {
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
      if (cross) {
        count++
        const c = [...s, ...t].reduce((m, v) => [m[0]! + points[v]!.x / 6, m[1]! + points[v]!.y / 6, m[2]! + points[v]!.z / 6], [0, 0, 0])
        found.push(c)
      }
    }
  }
  return count
}

it('where-diff', () => {
  const g = globalThis as { __PR0?: boolean; __PR0B?: string; __PR0C_HB?: number }
  const ids = (process.env.PR0C_BODIES ?? 'full_f').split(',')
  const at = (process.env.PR0C_AT ?? 'hip_turn:1.6').split(',').map((s) => s.split(':') as [string, string])
  const hb = Number(process.env.PR0C_HB_TRY ?? 2)
  for (const id of ids) {
    const body = ROW_BODIES.find((b) => b.id === id)!
    const { skeleton } = body
    const build = (pr0: boolean) => {
      g.__PR0 = pr0
      g.__PR0B = pr0 ? 'A' : ''
      g.__PR0C_HB = hb
      ;(g as { __PR0C_HALF?: boolean }).__PR0C_HALF = process.env.PR0C_HALF_TRY === '1'
      const mannequin = createMannequin(skeleton, { THREE })
      let pelvis!: THREE.Mesh
      let thoracic!: THREE.Mesh
      mannequin.root.traverse((o) => { if (o.name === 'skin:pelvis') pelvis = o as THREE.Mesh; if (o.name === 'skin:thoracic') thoracic = o as THREE.Mesh })
      return { mannequin, pelvis, thoracic }
    }
    const pr0 = build(true)
    const head = build(false)
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const show = (m: ReturnType<typeof build>): void => { pure.poseSkeleton(skeleton, pose, posed); m.mannequin.apply(posed); m.mannequin.root.updateMatrixWorld(true) }
    show(pr0)
    show(head)
    const restP = normalsOf(joinedTrunk(pr0.pelvis, pr0.thoracic))
    const restH = normalsOf(joinedTrunk(head.pelvis, head.thoracic))
    const lt = pr0.pelvis.userData.lowerTrunk as { crotchY: number }
    for (const [s, ts] of at) {
      const t = Number(ts)
      const compiled = pure.compileSequence(skeleton, SEQUENCES(skeleton).find((q) => q.id === s)!)
      pure.sampleSequence(compiled, t, pose)
      show(pr0)
      show(head)
      const fmt = (w: number[][]) => w.map((c) => `(${c[0]!.toFixed(3)},${(c[1]! - lt.crotchY).toFixed(3)},${c[2]!.toFixed(3)})`).sort().join(' ')
      for (const [name, m, rest] of [['PR0c', pr0, restP], ['HEAD', head, restH]] as const) {
        const joined = joinedTrunk(m.pelvis, m.thoracic)
        const inv: number[][] = []
        const n = turnedInside(joined, rest, inv)
        const { points, triangles } = welded(joined)
        const cr: number[][] = []
        const c = crossings(points, triangles, cr)
        console.log(`WHERE ${id} ${s} ${t} ${name}: inverted ${n} ${fmt(inv)}`)
        console.log(`WHERE ${id} ${s} ${t} ${name}: crossed ${c} ${fmt(cr)}`)
        if (name === 'PR0c' && process.env.PR0C_PAIRS) {
          // the crossing pairs over the lower piece alone (unwelded ids), with each triangle's thigh side
          const lt2 = m.pelvis.userData.lowerTrunk as { thighSide: Int8Array }
          const pos = m.pelvis.geometry.getAttribute('position')
          const idx = m.pelvis.geometry.index!
          const pts: THREE.Vector3[] = []
          for (let v = 0; v < pos.count; v++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, v))
          const tris: [number, number, number][] = []
          for (let i = 0; i < idx.count; i += 3) tris.push([idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)])
          const w2 = welded(m.pelvis)
          const found: number[][] = []
          const n2 = crossings(w2.points, w2.triangles, found)
          // map welded triangle -> sides via original triangles (same order)
          const pairs = new Map<string, number>()
          const sideOf = (t: number) => tris[t]!.map((v) => lt2.thighSide[v]!).join('')
          const ray = new THREE.Ray()
          void ray
          // recompute pairs with sides (same rule, brute force over boxes)
          const boxes = w2.triangles.map((t) => new THREE.Box3().setFromPoints(t.map((v) => w2.points[v]!)))
          let k = 0
          const depths: number[] = []
          for (let i = 0; i < w2.triangles.length; i++) for (let j = i + 1; j < w2.triangles.length; j++) {
            if (!boxes[i]!.intersectsBox(boxes[j]!)) continue
            const one: number[][] = []
            if (crossings(w2.points, [w2.triangles[i]!, w2.triangles[j]!], one) === 1) {
              k++
              const key = `${sideOf(i)} x ${sideOf(j)}`
              // how far each triangle reaches behind the other's face (its vertices' signed distance to the other's plane, outward normal)
              const depthBehind = (a: number, b: number): number => {
                const [p0, p1, p2] = w2.triangles[b]!.map((v) => w2.points[v]!)
                const nrm = p1!.clone().sub(p0!).cross(p2!.clone().sub(p0!)).normalize()
                return Math.max(0, ...w2.triangles[a]!.map((v) => -nrm.dot(w2.points[v]!.clone().sub(p0!))))
              }
              depths.push(Math.min(depthBehind(i, j), depthBehind(j, i)) * 1000)
              pairs.set(key, (pairs.get(key) ?? 0) + 1)
            }
          }
          depths.sort((a, b) => a - b)
          console.log(`PAIRS lower-only ${n2} (${k}):`, JSON.stringify([...pairs]), `depth mm median ${depths[depths.length >> 1]?.toFixed(2)} max ${depths[depths.length - 1]?.toFixed(2)}`)
        }
      }
    }
    pr0.mannequin.dispose()
    head.mannequin.dispose()
  }
}, 3_600_000)
