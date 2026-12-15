import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_COLORS, createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * No dark cap on a shared skin seam (revisor-z-fighting, PR #846: a dotted line round the trunk at about 0.98 m). Where two skin pieces share a ring of vertices (the lower trunk's
 * top is the thoracic piece's bottom), a cap across that ring lies in the plane where the two skins meet: along the ring its pixels have the skin's depth, and the depth test let
 * the dark through here and there, a dotted line. The joined skin needs no cap (the core under it is the spine's, inside the skin). Read at rest, in the world: the vertices
 * two skin pieces share (within SHARED) are the seams; no triangle drawn dark may have a vertex on one.
 */
const { bodyMeasuresOf, buildSkeleton } = pure
const SHARED = 1e-6
const CELL = 1e-5

type Tri = { readonly mesh: THREE.Mesh; readonly points: readonly THREE.Vector3[]; readonly color: number }

const trianglesOf = (mesh: THREE.Mesh): Tri[] => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.getIndex()
  const count = index ? index.count : position.count
  const corner = (i: number): number => (index ? index.getX(i) : i)
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  const groups = Array.isArray(mesh.material) && mesh.geometry.groups.length > 0 ? mesh.geometry.groups : [{ start: 0, count, materialIndex: 0 }]
  const out: Tri[] = []
  for (const group of groups) {
    const color = (materials[group.materialIndex ?? 0] as THREE.MeshStandardMaterial).color.getHex()
    for (let i = group.start; i + 2 < Math.min(count, group.start + group.count); i += 3) {
      out.push({ mesh, color, points: [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, corner(i + k)).applyMatrix4(mesh.matrixWorld)) })
    }
  }
  return out
}
const keyOf = (p: THREE.Vector3, dx = 0, dy = 0, dz = 0): string => `${Math.round(p.x / CELL) + dx},${Math.round(p.y / CELL) + dy},${Math.round(p.z / CELL) + dz}`

describe('no dark cap on a shared skin seam', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s"', (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    mannequin.root.updateMatrixWorld(true)
    const triangles: Tri[] = []
    mannequin.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh && mesh.visible) triangles.push(...trianglesOf(mesh))
    })
    // every skin vertex, by cell, with the mesh it is on
    const skin = new Map<string, { p: THREE.Vector3; mesh: THREE.Mesh }[]>()
    for (const t of triangles) {
      if (t.color !== MANNEQUIN_COLORS.body) continue
      for (const p of t.points) {
        const key = keyOf(p)
        const list = skin.get(key) ?? []
        list.push({ p, mesh: t.mesh })
        skin.set(key, list)
      }
    }
    const near = (p: THREE.Vector3): { p: THREE.Vector3; mesh: THREE.Mesh }[] => {
      const found: { p: THREE.Vector3; mesh: THREE.Mesh }[] = []
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const s of skin.get(keyOf(p, dx, dy, dz)) ?? []) if (s.p.distanceTo(p) <= SHARED) found.push(s)
      return found
    }
    // a seam point: a skin vertex of one piece with a skin vertex of another piece on it
    const onSeam = (p: THREE.Vector3): boolean => new Set(near(p).map((s) => s.mesh)).size >= 2
    const seams = new Set<string>()
    for (const list of skin.values()) for (const s of list) if (onSeam(s.p)) seams.add(s.mesh.name)
    const offending = new Set<string>()
    for (const t of triangles) if (t.color === MANNEQUIN_COLORS.dark && t.points.some(onSeam)) offending.add(t.mesh.name)
    // the waist seam (lower trunk and thoracic piece) is there: the guard reads something
    expect([...seams].sort()).toEqual(expect.arrayContaining(['skin:pelvis', 'skin:thoracic']))
    expect([...offending], 'pieces with a dark triangle on a shared skin seam').toEqual([])
    // and the waist's ring is one ring: the thoracic piece's first vertices are the lower trunk's, the same floats across (x, z in each piece's own frame; the two frames differ
    // by a height only at rest), so the two skins meet edge on edge with no sliver between them
    const piece = (name: string): THREE.Mesh => triangles.find((t) => t.mesh.name === name)!.mesh
    const lower = piece('skin:pelvis')
    const upper = piece('skin:thoracic')
    const seam = (lower.userData.rings as { outline: unknown[] }[])[0]!.outline.length
    const a = lower.geometry.getAttribute('position')
    const b = upper.geometry.getAttribute('position')
    const pa = new THREE.Vector3()
    const pb = new THREE.Vector3()
    for (let v = 0; v < seam; v++) {
      expect([a.getX(v), a.getZ(v)], `seam vertex ${v}`).toEqual([b.getX(v), b.getZ(v)])
      expect(pa.fromBufferAttribute(a, v).applyMatrix4(lower.matrixWorld).distanceTo(pb.fromBufferAttribute(b, v).applyMatrix4(upper.matrixWorld))).toBeLessThan(SHARED)
    }
    mannequin.dispose()
  })
})
