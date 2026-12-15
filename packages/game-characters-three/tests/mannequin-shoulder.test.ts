import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { GRID_ROW } from './helpers/mannequin-row'
import { mannequinMeasuresOf } from '../src/testing'

/**
 * The shoulder of the mannequin is one surface (spec 027, boneco/frente-boneco.md item 0a: "ombro contínuo, braço e tronco numa superfície só"): the thoracic piece is open at each
 * armhole and the upper arm's sleeve (shoulder.ts) carries the skin on from the armhole's border to the arm, rebuilt every frame from the posed nodes. In every frame of every animation
 * of the body (the demo sequences, the ported attack clips and the sweep of every joint), on the bodies of the row:
 * - the seam is closed: the sleeve's first row is the armhole's border, vertex for vertex, wherever the nodes are (no slit opens between arm and trunk);
 * - the humeral head (a sphere of the shoulder joint's breadth, never wider than the arm section under it) lies inside the skin, read as one closed surface (the trunk's pieces and the
 *   two arms: the sleeves close the armholes);
 * - the sleeve folds over itself no more than it does today, per animation (`FOLDS`): a fold is a pair of the sleeve's triangles that cross. The old shoulder (a tube pushed into the
 *   trunk under a dome) has no sleeve and fails the first guard.
 */
const { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, compileSequence, sampleSequence, bodyAnimationsOf } = pure
/** Frames per animation checked (evenly spaced over its duration, both ends included). */
const FRAMES = 12
/** How far a sleeve vertex of the border may lie from the thoracic piece's vertex it continues (metres): float noise of the two nodes' matrices. */
const SEAM = 1e-6
/** Directions on the head's sphere: the 26 of a cube's faces, edges and corners. */
const DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new THREE.Vector3(x, y, z)))).filter((d) => d.lengthSq() > 0).map((d) => d.normalize())
/**
 * The most folds of both sleeves together in any frame of an animation, by body and animation, as drawn today: the armpit's columns, where the border's bottom edge meets the arm's
 * inside pressed against the trunk's side, cross their neighbours over a few millimetres. They may only go down.
 */
const FOLDS: Readonly<Record<string, number>> = {}
const PROBE = process.env.SHOULDER_PROBE

const named = (root: THREE.Object3D, name: string): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found.push(object as THREE.Mesh)
  })
  return found
}

/** The world triangles of the meshes, nine numbers each. */
const worldTriangles = (meshes: readonly THREE.Mesh[], rows?: number): Float64Array => {
  const out: number[] = []
  const v = new THREE.Vector3()
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()!
    const count = rows === undefined ? index.count : Math.min(index.count, rows * (mesh.userData.armhole as { around: number }).around * 6)
    for (let k = 0; k < count; k++) {
      v.fromBufferAttribute(position, index.getX(k)).applyMatrix4(mesh.matrixWorld)
      out.push(v.x, v.y, v.z)
    }
  }
  return Float64Array.from(out)
}

/**
 * Whether the point is inside the closed, outward-wound surface the triangles make: the winding number of a ray from it, each crossing counted by the side it crosses from (Möller-Trumbore),
 * is not zero. Not the parity: where the hanging arm rests pressed into the trunk's side the surface passes through itself, and a point in both counts twice.
 */
const RAY = new THREE.Vector3(1, 0.0123, 0.0071).normalize()
const inside = (tri: Float64Array, x: number, y: number, z: number): boolean => {
  const [dx, dy, dz] = [RAY.x, RAY.y, RAY.z]
  let crossings = 0
  for (let k = 0; k < tri.length; k += 9) {
    const e1x = tri[k + 3]! - tri[k]!, e1y = tri[k + 4]! - tri[k + 1]!, e1z = tri[k + 5]! - tri[k + 2]!
    const e2x = tri[k + 6]! - tri[k]!, e2y = tri[k + 7]! - tri[k + 1]!, e2z = tri[k + 8]! - tri[k + 2]!
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
    const det = e1x * px + e1y * py + e1z * pz
    if (Math.abs(det) < 1e-14) continue
    const tx = x - tri[k]!, ty = y - tri[k + 1]!, tz = z - tri[k + 2]!
    const u = (tx * px + ty * py + tz * pz) / det
    if (u < 0 || u > 1) continue
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
    const w = (dx * qx + dy * qy + dz * qz) / det
    if (w < 0 || u + w > 1) continue
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) crossings += det > 0 ? 1 : -1
  }
  return crossings !== 0
}

/** Pairs of triangles (nine numbers each) that share no corner and cross: an edge of one goes through the other. */
const folds = (tri: Float64Array): number => {
  const n = tri.length / 9
  const corner = (t: number, c: number): THREE.Vector3 => new THREE.Vector3(tri[t * 9 + c * 3], tri[t * 9 + c * 3 + 1], tri[t * 9 + c * 3 + 2])
  const corners = Array.from({ length: n }, (_, t) => [corner(t, 0), corner(t, 1), corner(t, 2)] as const)
  const boxes = corners.map((c) => new THREE.Box3().setFromPoints([...c]))
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => boxes[a]!.min.x - boxes[b]!.min.x)
  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const shares = (a: readonly THREE.Vector3[], b: readonly THREE.Vector3[]): boolean => a.some((p) => b.some((q) => p.distanceToSquared(q) < 1e-16))
  const through = (a: THREE.Vector3, b: THREE.Vector3, t: readonly THREE.Vector3[]): boolean => {
    const length = a.distanceTo(b)
    if (length < 1e-9) return false
    ray.set(a, b.clone().sub(a).normalize())
    const found = ray.intersectTriangle(t[0]!, t[1]!, t[2]!, false, hit)
    return found !== null && a.distanceTo(hit) < length - 1e-7 && a.distanceTo(hit) > 1e-7
  }
  let count = 0
  for (let i = 0; i < n; i++) {
    const s = corners[order[i]!]!
    const box = boxes[order[i]!]!
    for (let j = i + 1; j < n; j++) {
      const other = boxes[order[j]!]!
      if (other.min.x > box.max.x) break
      if (!box.intersectsBox(other)) continue
      const t = corners[order[j]!]!
      if (shares(s, t)) continue
      if ([0, 1, 2].some((k) => through(s[k]!, s[(k + 1) % 3]!, t) || through(t[k]!, t[(k + 1) % 3]!, s))) count++
    }
  }
  return count
}

const BODIES = process.env.SHOULDER_BODIES ? GRID_ROW.filter((body) => process.env.SHOULDER_BODIES!.split(',').includes(body.id)) : GRID_ROW

describe('the shoulder of the mannequin: arm and trunk one surface', () => {
  it.each(BODIES.map((body) => [body.id, body] as const))('closes the seam, keeps the humeral head in the skin and folds no more than today in every frame of every animation for "%s"', (_id, body) => {
    const skeleton = buildSkeleton(mannequinMeasuresOf(body))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const S = skeleton.measures.sections
    const e = pure.extentsOf('upperArm', S.upperArm.proximal)
    const head = Math.min(S.joints.shoulder, e.x, e.z) / 2
    const thoracic = named(mannequin.root, 'skin:thoracic')[0]!
    const arms = named(mannequin.root, 'skin:upperArm')
    expect(arms).toHaveLength(2)
    const closed = [...named(mannequin.root, 'skin:pelvis'), thoracic, ...arms]
    const open: string[] = []
    const exposed: string[] = []
    const seen: Record<string, number> = {}
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const centre = new THREE.Vector3()
    const check = (animation: string, label: string, pose: Float64Array): void => {
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      const trunkPosition = thoracic.geometry.getAttribute('position')
      let gap = 0
      for (const arm of arms) {
        const { border } = arm.userData.armhole as { border: Uint32Array }
        const position = arm.geometry.getAttribute('position')
        for (let q = 0; q < border.length; q++) {
          a.fromBufferAttribute(position, q).applyMatrix4(arm.matrixWorld)
          b.fromBufferAttribute(trunkPosition, border[q]!).applyMatrix4(thoracic.matrixWorld)
          gap = Math.max(gap, a.distanceTo(b))
        }
      }
      if (gap > SEAM) open.push(`${animation} ${label}: ${(gap * 1000).toFixed(3)} mm`)
      const surface = worldTriangles(closed)
      for (const s of ['L', 'R']) {
        mannequin.nodes.get(`shoulder${s}`)!.getWorldPosition(centre)
        const out = DIRECTIONS.filter((d) => !inside(surface, centre.x + d.x * head, centre.y + d.y * head, centre.z + d.z * head)).length
        if (out) exposed.push(`${animation} ${label} ${s}: ${out} of ${DIRECTIONS.length} points of the head outside the skin`)
      }
      const rows = (arms[0]!.userData.armhole as { rows: number }).rows + 1
      const count = arms.reduce((sum, arm) => sum + folds(worldTriangles([arm], rows)), 0)
      seen[animation] = Math.max(seen[animation] ?? 0, count)
    }
    check('rest', 'rest', createPose(skeleton))
    for (const animation of bodyAnimationsOf(skeleton)) {
      const compiled = compileSequence(skeleton, animation)
      for (let f = 0; f <= FRAMES; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / FRAMES) * compiled.sequence.duration, pose)
        check(animation.id, `frame ${f}`, pose)
      }
    }
    if (PROBE) console.log('FOLDS', body.id, JSON.stringify(seen))
    expect(open.slice(0, 8), `${open.length} open`).toEqual([])
    expect(exposed.slice(0, 8), `${exposed.length} exposed`).toEqual([])
    const more = Object.entries(seen).filter(([id, count]) => count > (FOLDS[`${body.id} ${id}`] ?? 0)).map(([id, count]) => `${id}: ${count} > ${FOLDS[`${body.id} ${id}`] ?? 0}`)
    expect(more).toEqual([])
    mannequin.dispose()
  })
})
