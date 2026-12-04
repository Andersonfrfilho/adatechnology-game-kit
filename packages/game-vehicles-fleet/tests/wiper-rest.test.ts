import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import type { WiperTag } from '../src/vehicles/moving-parts'
import { makeFleetKit } from './helpers/kit'

/** A wiper lies on its windshield: no point of it further off the glass under it than this (m), the arm's radius and its lift together. */
const MOST_OFF_GLASS = 0.03
/** Nor sunk into it more than this (m). */
const MOST_INTO_GLASS = 0.002
/** And it touches the glass: along the whole arm, its underside (or the foot of the spindle's nut) no further off the glass under it than this (m). */
const MOST_UNDER_GAP = 0.005
/** Points along an arm where its underside is measured. */
const ARM_SAMPLES = 9
/** Steps the sweep is measured at, from rest to the top of its arc. */
const SWEEP_STEPS = 24
/** And it rests along the foot of the pane: no point of it higher up the glass than this share of the pane's height. */
const HIGHEST_ON_PANE = 0.25

type Wiper = { readonly part: THREE.Object3D; readonly tag: WiperTag }

const kit = makeFleetKit('pt-BR')
const v = new THREE.Vector3()
const ray = new THREE.Raycaster()
/** How far above the glass a probe ray starts (m). */
const RAY_START = 0.2
/** A ray exactly on an edge between two of the pane's triangles can slip between them: it is tried again this far to either side (m). */
const RAY_NUDGE = 1e-5
/** Nor wider than its pane: no point of it further across than the glass is at that height, more than this (m); past it the arm lies on the pillar. */
const MOST_PAST_SIDE = 0.005

function pointsOf(mesh: THREE.Object3D, into: THREE.Matrix4): THREE.Vector3[] {
  const geometry = (mesh as THREE.Mesh).geometry
  const position = geometry?.attributes.position
  if (!position) return []
  const toVehicle = new THREE.Matrix4().multiplyMatrices(into, mesh.matrixWorld)
  const out: THREE.Vector3[] = []
  for (let i = 0; i < position.count; i++) out.push(v.fromBufferAttribute(position, i).applyMatrix4(toVehicle).clone())
  return out
}

/** The pane a wiper lies on, in the vehicle's frame: its mesh, its outward normal, the way up it and its centre. */
type Pane = { readonly mesh: THREE.Mesh; readonly normal: THREE.Vector3; readonly up: THREE.Vector3; readonly centre: THREE.Vector3 }

/**
 * How far `p` stands off the windshield along its outward normal (m), measured on the glass under it, or at most `MOST_PAST_SIDE` in from it,
 * across and up the pane (a point that far over the pane's side or foot still lies on its trim); null further off the pane.
 */
function heightOverGlass(pane: Pane, p: THREE.Vector3): number | null {
  const { mesh, normal, up, centre } = pane
  const across = new THREE.Vector3(0, 0, -Math.sign(p.z) * (MOST_PAST_SIDE + RAY_NUDGE))
  const inUp = up.clone().multiplyScalar(Math.sign(centre.clone().sub(p).dot(up)) * (MOST_PAST_SIDE + RAY_NUDGE))
  const tries = [new THREE.Vector3(), new THREE.Vector3(0, 0, RAY_NUDGE), new THREE.Vector3(0, 0, -RAY_NUDGE), across, inUp, across.clone().add(inUp)]
  for (const shift of tries) {
    ray.set(p.clone().add(shift).addScaledVector(normal, RAY_START), normal.clone().negate())
    const hit = ray.intersectObject(mesh)[0]
    if (hit) return hit.distance - RAY_START
  }
  return null
}

/**
 * The ends of a wiper piece's axis (a rod drawn by `c.rod` or a nut by `c.cylinder`, both along their own y) and its radius, in the vehicle's
 * frame, from the drawn points (a car's warp moves them off the piece's origin).
 */
function axisOf(mesh: THREE.Object3D, into: THREE.Matrix4): { a: THREE.Vector3; b: THREE.Vector3; radius: number } {
  const geometry = (mesh as THREE.Mesh).geometry
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  const x = (min.x + max.x) / 2,
    z = (min.z + max.z) / 2
  const toVehicle = new THREE.Matrix4().multiplyMatrices(into, mesh.matrixWorld)
  return { a: new THREE.Vector3(x, min.y, z).applyMatrix4(toVehicle), b: new THREE.Vector3(x, max.y, z).applyMatrix4(toVehicle), radius: Math.max(max.x - min.x, max.z - min.z) / 2 }
}

/** Where a point of a wiper is with its arm turned `angle` about its spindle on the glass's normal, as `createVehicleBody` turns it. */
function swept(p: THREE.Vector3, tag: WiperTag, angle: number): THREE.Vector3 {
  const spindle = new THREE.Vector3(...tag.spindle)
  return p.clone().sub(spindle).applyAxisAngle(new THREE.Vector3(...tag.axis).normalize(), angle).add(spindle)
}

// every model of the fleet that parks a wiper on its windshield (the cars of both car builders); the trucks' and buses' wipers are drawn
// without the tag and are not measured here
describe('a wiper parks at the foot of its windshield and lies on the glass all along its sweep', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const c = kit.build(id, 'intact')
    const wipers = ((c as unknown as { wipers?: Wiper[] }).wipers ?? []).filter((w) => (w.part as THREE.Mesh).isMesh)
    if (!wipers.length) return
    c.root.updateMatrixWorld(true)
    const into = new THREE.Matrix4().copy(c.vehicle.matrixWorld).invert()
    const pane = c.glass.find((g) => (g.userData.glass as { key?: string }).key === 'windshield')
    expect(pane, `${id}: a wiper with no windshield`).toBeTruthy()
    const glass = pointsOf(pane!, into)
    const glassMesh = new THREE.Mesh(
      (pane as THREE.Mesh).geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(into, pane!.matrixWorld)),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    )
    const normal = new THREE.Vector3(...wipers[0]!.tag.axis).normalize()
    if (normal.x < 0) normal.negate()
    const up = new THREE.Vector3(-normal.y, normal.x, 0)
    if (up.y < 0) up.negate()
    const centre = glass.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / glass.length)
    const onPane: Pane = { mesh: glassMesh, normal, up, centre }
    const heights = glass.map((p) => p.dot(up))
    const foot = Math.min(...heights),
      span = Math.max(...heights) - foot
    // the pane's half width at its foot and at its top, measured on its own points: in between it is a straight side
    const halfNear = (share: number): number => Math.max(...glass.filter((p) => Math.abs((p.dot(up) - foot) / span - share) < 0.05).map((p) => Math.abs(p.z)))
    const halfFoot = halfNear(0),
      halfTop = halfNear(1)
    for (const { part, tag } of wipers) {
      const points = pointsOf(part, into)
      const high = Math.max(...points.map((p) => (p.dot(up) - foot) / span))
      const where = `${id}: wiper ${tag.arm} (${part.name || (part as THREE.Mesh).geometry.type})`
      expect(high, `${where} climbs across the pane`).toBeLessThanOrEqual(HIGHEST_ON_PANE)
      const past = Math.max(...points.map((p) => Math.abs(p.z) - (halfFoot + (halfTop - halfFoot) * ((p.dot(up) - foot) / span))))
      expect(past, `${where} reaches past the side of the pane`).toBeLessThanOrEqual(MOST_PAST_SIDE)
      // parked and all along its sweep, it lies on the glass under it, whatever the glass's curve there
      const { a, b, radius } = axisOf(part, into)
      const along = Math.abs(b.clone().sub(a).normalize().dot(normal)) < 0.5
      const under = along
        ? Array.from({ length: ARM_SAMPLES }, (_, k) => ({ p: a.clone().lerp(b, k / (ARM_SAMPLES - 1)), below: radius }))
        : [{ p: a.dot(normal) < b.dot(normal) ? a : b, below: 0 }]
      for (let step = 0; step <= SWEEP_STEPS; step++) {
        const angle = (tag.sweep * step) / SWEEP_STEPS
        const at = `${where} at ${angle.toFixed(2)} rad of its sweep`
        const off = points.map((p) => heightOverGlass(onPane, swept(p, tag, angle)))
        expect(off.every((h) => h !== null), `${at} leaves the pane`).toBe(true)
        expect(Math.max(...(off as number[])), `${at} stands off the glass`).toBeLessThanOrEqual(MOST_OFF_GLASS)
        expect(Math.min(...(off as number[])), `${at} sinks into the glass`).toBeGreaterThanOrEqual(-MOST_INTO_GLASS)
        for (const { p, below } of under) {
          const h = heightOverGlass(onPane, swept(p, tag, angle))
          expect(h, `${at} leaves the pane`).not.toBeNull()
          expect(h! - below, `${at} does not touch the glass`).toBeLessThanOrEqual(MOST_UNDER_GAP)
          expect(h! - below, `${at} sinks into the glass`).toBeGreaterThanOrEqual(-MOST_INTO_GLASS)
        }
      }
    }
  })
})
