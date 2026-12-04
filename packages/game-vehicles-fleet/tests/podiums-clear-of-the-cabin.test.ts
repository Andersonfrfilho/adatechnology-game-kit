import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * The podium a seat over a wheel housing stands on never goes into anything drawn in the cabin: a fare box, a turnstile, a step, the backrest of the seat
 * ahead, another podium. Resting on the floor and carrying a seat is touching, not crossing: each podium is shrunk by `TOUCH` before it is tested. A
 * podium is drawn into the base of its seat, which keeps its boxes (`userData.podium`, in the vehicle's own space). The rule is of the interior, not of
 * a model, so no vehicle is named here.
 */

/** A podium is shrunk by this on every side before it is tested, metres. */
const TOUCH = 0.002
/** A podium stands on what is drawn under it: something within this below its foot, metres. */
const STANDS = 0.02
/** A podium as thin as this is a slab over a housing, which rests on the arch's crown, metres. */
const SLAB = 0.031

const kit = makeFleetKit()

type Point = [number, number, number]

/** The part of a polygon on one side of an axis-aligned plane. */
function clipped(polygon: Point[], axis: 0 | 1 | 2, value: number, keepBelow: boolean): Point[] {
  const keeps = (p: Point): boolean => (keepBelow ? p[axis] <= value : p[axis] >= value)
  const out: Point[] = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!
    const b = polygon[(i + 1) % polygon.length]!
    if (keeps(a)) out.push(a)
    if (keeps(a) !== keeps(b)) {
      const t = (value - a[axis]) / (b[axis] - a[axis])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    }
  }
  return out
}

/** Whether a triangle reaches into the box. */
function crosses(triangle: Point[], box: THREE.Box3): boolean {
  let polygon = triangle
  for (const axis of [0, 1, 2] as const) {
    polygon = clipped(clipped(polygon, axis, box.max.getComponent(axis), true), axis, box.min.getComponent(axis), false)
    if (!polygon.length) return false
  }
  return true
}

/** The height of the highest drawn triangle under (`x`, `z`), at most `top` high, seen from above; -Infinity when none is. */
function floorUnder(triangles: readonly Point[][], { x, z, top }: { x: number; z: number; top: number }): number {
  let best = -Infinity
  for (const [a, b, c] of triangles as Array<[Point, Point, Point]>) {
    const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
    if (!det) continue
    const wa = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det
    const wb = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det
    if (wa < 0 || wb < 0 || wa + wb > 1) continue
    const y = wa * a[1] + wb * b[1] + (1 - wa - wb) * c[1]
    if (y <= top && y > best) best = y
  }
  return best
}

/** What each podium of a vehicle goes into: `podium → mesh` (the mesh's material and position), empty when nothing. */
function podiumCrossings(id: string): string[] {
  const c = kit.build(id, 'intact') as unknown as { vehicle: THREE.Object3D }
  c.vehicle.updateMatrixWorld(true)
  const inverse = c.vehicle.matrixWorld.clone().invert()
  const meshes: THREE.Mesh[] = []
  c.vehicle.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh && mesh.visible && !mesh.userData.decal) meshes.push(mesh)
  })
  type Laid = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
  const podiums = meshes.flatMap((base) => ((base.userData.podium ?? []) as Laid[]).map((b) => ({ base, b })))
  const found: string[] = []
  const below: Point[][] = []
  if (podiums.length) {
    for (const mesh of meshes) {
      const toVehicle = inverse.clone().multiply(mesh.matrixWorld)
      const position = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.getIndex()
      const count = index ? index.count : position.count
      const at = (k: number): Point => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(toVehicle).toArray() as Point
      for (let t = 0; t + 2 < count; t += 3) below.push([at(t), at(t + 1), at(t + 2)])
    }
  }
  for (const [which, { base, b }] of podiums.entries()) {
    // it stands on something drawn: under every point of a full-height piece, under some point of a slab on the arch
    const samples = [0.1, 0.5, 0.9].flatMap((fx) => [0.1, 0.5, 0.9].map((fz) => ({ x: b.x0 + (b.x1 - b.x0) * fx, z: b.z0 + (b.z1 - b.z0) * fz, top: b.y0 + TOUCH })))
    const gaps = samples.map((sample) => b.y0 - floorUnder(below, sample))
    const isSlab = b.y1 - b.y0 <= SLAB
    if (isSlab ? !gaps.some((gap) => gap <= STANDS) : !gaps.every((gap) => gap <= STANDS)) {
      found.push(`podium ${which} at x ${b.x0.toFixed(2)}..${b.x1.toFixed(2)} z ${b.z0.toFixed(2)}..${b.z1.toFixed(2)} stands on air: ${gaps.map((gap) => gap.toFixed(3)).join(' ')}`)
    }
    const box = new THREE.Box3(new THREE.Vector3(b.x0, b.y0, b.z0), new THREE.Vector3(b.x1, b.y1, b.z1)).expandByScalar(-TOUCH)
    // the other podiums, as boxes
    for (const [other, { b: o }] of podiums.entries()) {
      if (other !== which && box.intersectsBox(new THREE.Box3(new THREE.Vector3(o.x0, o.y0, o.z0), new THREE.Vector3(o.x1, o.y1, o.z1)))) found.push(`podium ${which} → podium ${other}`)
    }
    for (const mesh of meshes) {
      if (mesh === base) continue
      const toVehicle = inverse.clone().multiply(mesh.matrixWorld)
      const position = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.getIndex()
      const count = index ? index.count : position.count
      const v = new THREE.Vector3()
      const at = (k: number): Point => v.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(toVehicle).toArray() as Point
      for (let t = 0; t + 2 < count; t += 3) {
        if (!crosses([at(t), at(t + 1), at(t + 2)], box)) continue
        const where = box.getCenter(new THREE.Vector3()).toArray().map((n) => n.toFixed(2)).join(',')
        const what = mesh.position.toArray().map((n) => n.toFixed(2)).join(',')
        found.push(`podium@${where} → ${(mesh.material as THREE.Material).name || mesh.name || 'mesh'}@${what}`)
        break
      }
    }
  }
  return found
}

describe('the podiums of the seats over wheel housings go into nothing drawn, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    expect(podiumCrossings(id)).toEqual([])
  })
})
