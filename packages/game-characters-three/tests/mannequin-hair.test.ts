import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { HAIR_STYLES, createMannequin } from '../src/mannequin'
import { ringPoint } from '../src/mannequin/loft'
import type { Ring } from '../src/mannequin/loft'

/**
 * The mannequin's hair (spec 027): every cut is one shell over the scalp, under the head joint, shaped from the head as drawn. It covers the scalp above the hairline, stands
 * off it (never inside the head surface nor the ears), the cuts that fall hang below the head at the back and sides, and nothing of it comes down in front of the face. Bodies
 * of every size (a child, both sexes, the extremes of stature) so the shape scales with the measures.
 */
const { bodyMeasuresOf, buildSkeleton } = pure
const BODIES = [
  { name: 'child', stature: 1.15, sex: 'male', age: 6, build: 1 },
  { name: 'average M', stature: 1.75, sex: 'male', age: 30, build: 1 },
  { name: 'average F', stature: 1.63, sex: 'female', age: 30, build: 1 },
  { name: 'tall strong M', stature: 2.1, sex: 'male', age: 30, build: 1.35 },
  { name: 'short thin F', stature: 1.4, sex: 'female', age: 30, build: 0.75 },
] as const
const STYLES = HAIR_STYLES.filter((style) => style !== 'none')
/** The most the hairline may turn between two samples (degrees): a smooth curve over the shell's columns turns far less; a step or a notch turns more. */
const MAX_TURN = 35

/** How far a point is outside the head surface at its height: above 1 outside, below 1 inside (the ring's superellipse, interpolated like the loft). */
const outsideHead = (rings: readonly Ring[], p: THREE.Vector3): number => {
  if (p.y > rings[0]!.y || p.y < rings[rings.length - 1]!.y) return Infinity
  let i = 0
  while (rings[i + 1]!.y > p.y) i++
  const [a, b] = [rings[i]!, rings[i + 1]!]
  const u = (a.y - p.y) / (a.y - b.y)
  // the surface point along the same horizontal direction, found on the two rings around it by the angle that points there
  const reach = (ring: Ring): number => {
    const cz = ring.cz ?? 0
    const want = Math.atan2(p.x, p.z - cz)
    let best = 0
    let bestGap = Infinity
    for (let k = 0; k < 720; k++) {
      const [x, z] = ringPoint(ring, (k / 720) * Math.PI * 2)
      const gap = Math.abs(Math.atan2(Math.sin(Math.atan2(x, z - cz) - want), Math.cos(Math.atan2(x, z - cz) - want)))
      if (gap < bestGap) [bestGap, best] = [gap, Math.hypot(x, z - cz)]
    }
    return best
  }
  const cz = (a.cz ?? 0) + ((b.cz ?? 0) - (a.cz ?? 0)) * u
  return Math.hypot(p.x, p.z - cz) / (reach(a) + (reach(b) - reach(a)) * u)
}

describe('mannequin hair', () => {
  it.each(BODIES.map((body) => [body.name, body] as const))('every cut of "%s" covers the scalp, stands off it and keeps clear of the face and the ears', (_name, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
    const m = skeleton.measures
    const h = m.headHeight
    for (const style of STYLES) {
      const mannequin = createMannequin(skeleton, { THREE, hair: style })
      const head = mannequin.nodes.get('head')!
      const hair = head.getObjectByName('hair')!
      // one mesh: one draw call, and it is under the head joint, so it follows the head in every pose
      const meshes: THREE.Mesh[] = []
      hair.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
      expect(meshes.length, style).toBe(1)
      expect(hair.parent).toBe(head)
      const mesh = meshes[0]!
      const rings = head.getObjectByName('cranium')!.userData.rings as Ring[]
      const brow = head.children.find((child) => child.name === 'brow')!.position
      const ears = head.children.filter((child) => child.name === 'ear')
      const eye = mannequin.nodes.get('eyeL')!.position
      const earTop = Math.max(...ears.map((ear) => ear.position.y + ear.scale.y))
      const position = mesh.geometry.getAttribute('position')
      const p = new THREE.Vector3()
      let highest = -Infinity
      let lowest = Infinity
      for (let k = 0; k < position.count; k++) {
        p.fromBufferAttribute(position, k)
        highest = Math.max(highest, p.y)
        lowest = Math.min(lowest, p.y)
        expect(outsideHead(rings, p), `${style}: vertex ${k} inside the head at ${p.toArray().map((v) => v.toFixed(3))}`).toBeGreaterThan(1)
        for (const ear of ears) {
          const q = p.clone().sub(ear.position).divide(ear.scale)
          expect(q.length(), `${style}: vertex ${k} inside an ear`).toBeGreaterThan(1)
        }
        // below the brows nothing in front of the eyes' plane, and nothing over the eyes
        if (p.y < brow.y) {
          expect(p.z, `${style}: vertex ${k} in front of the face`).toBeLessThan(eye.z)
          if (Math.abs(p.x) < eye.x + 0.06 * h) expect(p.z, `${style}: vertex ${k} over the face`).toBeLessThan(0)
        }
      }
      // the hairline is one smooth curve round the head: between consecutive samples the boundary turns by a bounded angle (no step, no notch at the ear)
      if (style === 'short' || style === 'tied') {
        const line = mesh.geometry.userData.hairline as [number, number, number][]
        for (let k = 0; k < line.length; k++) {
          const [p0, p1, p2] = [line[k]!, line[(k + 1) % line.length]!, line[(k + 2) % line.length]!].map((v) => new THREE.Vector3(...v))
          const turn = p1!.clone().sub(p0!).angleTo(p2!.clone().sub(p1!))
          expect(turn, `${style}: the hairline turns ${((turn * 180) / Math.PI).toFixed(0)} degrees at sample ${k + 1}`).toBeLessThan((MAX_TURN * Math.PI) / 180)
        }
      }
      // the tail keeps the girth of the hair it gathers (the hairline's length times a shell at least 2 mm thick) and ends round, not in a point
      if (style === 'tied') {
        const tail = mesh.geometry.userData.tail as { gathered: number; root: number; end: number }
        const line = mesh.geometry.userData.hairline as [number, number, number][]
        const perimeter = line.reduce((sum, p, k) => sum + new THREE.Vector3(...p).distanceTo(new THREE.Vector3(...line[(k + 1) % line.length]!)), 0)
        expect(tail.gathered).toBeGreaterThan(perimeter * 0.002)
        const gatheredRadius = Math.sqrt(tail.gathered / Math.PI)
        expect(tail.root, 'the tie presses the gathered hair, it does not make it a cord').toBeGreaterThan(0.75 * gatheredRadius)
        expect(tail.end, 'the tail ends blunt, most of its girth kept').toBeGreaterThan(0.6 * gatheredRadius)
        // and the mesh really is that thick at its end: the lowest ring of full girth, measured on the vertices under the head
        let lowest = Infinity
        for (let k = 0; k < position.count; k++) lowest = Math.min(lowest, position.getY(k))
        let width = 0
        for (let k = 0; k < position.count; k++) if (position.getY(k) < lowest + tail.end) width = Math.max(width, Math.abs(position.getX(k)))
        expect(width, 'the tail end is round, with its girth near the bottom').toBeGreaterThan(0.5 * tail.end)
      }
      // volume over the crown
      expect(highest - m.headAboveJoint, style).toBeGreaterThan(0.02 * h)
      // the cuts that fall hang below the mouth, the long one down to the shoulders
      if (style === 'medium' || style === 'long') expect(lowest, style).toBeLessThan(-0.3 * h)
      if (style === 'long') expect(lowest, style).toBeLessThan(m.cervicaleHeight - m.headJointHeight)
      // coverage: every line from the middle of the skull out through the scalp (the top of the head, the back down to the head joint) meets the hair
      const ray = new THREE.Raycaster()
      const cy = m.headAboveJoint - m.headHeight / 2
      const from = new THREE.Vector3(0, cy, 0)
      mesh.updateMatrixWorld(true)
      const local = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      for (let polar = 0; polar <= 8; polar++) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2
          // over the forehead only above the hairline (up to 40 degrees from the top), over the temples down to just above the brows, over the ears down to a little above their top, behind them down
          // to the level of the head joint
          const down = (y: number): number => Math.PI / 2 - Math.atan2(y - cy, m.headBreadth / 2)
          const reach = Math.cos(a) > 0.5 ? Math.PI / 4.5 : Math.cos(a) > 0.25 ? down(brow.y + 0.06 * h) : Math.cos(a) > -0.5 ? down(earTop + 0.08 * h) : Math.PI / 2 + Math.atan2(cy, m.headDepth / 2)
          const theta = (polar / 8) * reach
          const dir = new THREE.Vector3(Math.sin(theta) * Math.sin(a), Math.cos(theta), Math.sin(theta) * Math.cos(a)).normalize()
          ray.set(from, dir)
          expect(ray.intersectObject(local).length, `${style}: no hair along polar ${theta.toFixed(2)} azimuth ${a.toFixed(2)}`).toBeGreaterThan(0)
        }
      }
      local.material.dispose()
      mannequin.dispose()
    }
  })
})
