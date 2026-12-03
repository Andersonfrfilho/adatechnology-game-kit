import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fleetVehicleIds } from '../src'
import type { WiperTag } from '../src/vehicles/moving-parts'
import { makeFleetKit } from './helpers/kit'

/** A parked wiper lies on its windshield: no point of it further off the glass than this (m), the arm's radius and its lift together. */
const MOST_OFF_GLASS = 0.03
/** Nor sunk into it more than this (m). */
const MOST_INTO_GLASS = 0.002
/** And it rests along the foot of the pane: no point of it higher up the glass than this share of the pane's height. */
const HIGHEST_ON_PANE = 0.25
/** The windshield is one plane: none of its points further from the plane the wiper turns on than this (m). */
const PANE_FLAT = 0.004
/** Nor wider than its pane: no point of it further across than the glass is at that height, more than this (m); past it the arm lies on the pillar. */
const MOST_PAST_SIDE = 0.005

type Wiper = { readonly part: THREE.Object3D; readonly tag: WiperTag }

const kit = makeFleetKit('pt-BR')
const v = new THREE.Vector3()

function pointsOf(mesh: THREE.Object3D, into: THREE.Matrix4): THREE.Vector3[] {
  const geometry = (mesh as THREE.Mesh).geometry
  const position = geometry?.attributes.position
  if (!position) return []
  const toVehicle = new THREE.Matrix4().multiplyMatrices(into, mesh.matrixWorld)
  const out: THREE.Vector3[] = []
  for (let i = 0; i < position.count; i++) out.push(v.fromBufferAttribute(position, i).applyMatrix4(toVehicle).clone())
  return out
}

// every model of the fleet that parks a wiper on its windshield (the cars of both car builders); the trucks' and buses' wipers are drawn
// without the tag and are not measured here
describe('a parked wiper lies at the foot of its windshield, on the glass', () => {
  it.each(fleetVehicleIds)('%s', (id) => {
    const c = kit.build(id, 'intact')
    const wipers = ((c as unknown as { wipers?: Wiper[] }).wipers ?? []).filter((w) => (w.part as THREE.Mesh).isMesh)
    if (!wipers.length) return
    c.root.updateMatrixWorld(true)
    const into = new THREE.Matrix4().copy(c.vehicle.matrixWorld).invert()
    const pane = c.glass.find((g) => (g.userData.glass as { key?: string }).key === 'windshield')
    expect(pane, `${id}: a wiper with no windshield`).toBeTruthy()
    const glass = pointsOf(pane!, into)
    const normal = new THREE.Vector3(...wipers[0]!.tag.axis).normalize()
    if (normal.x < 0) normal.negate()
    const centre = glass.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / glass.length)
    const up = new THREE.Vector3(-normal.y, normal.x, 0)
    if (up.y < 0) up.negate()
    const heights = glass.map((p) => p.dot(up))
    const foot = Math.min(...heights),
      span = Math.max(...heights) - foot
    const flat = Math.max(...glass.map((p) => Math.abs(p.clone().sub(centre).dot(normal))))
    // the pane's half width at its foot and at its top, measured on its own points: in between it is a straight side
    const halfNear = (share: number): number => Math.max(...glass.filter((p) => Math.abs((p.dot(up) - foot) / span - share) < 0.05).map((p) => Math.abs(p.z)))
    const halfFoot = halfNear(0),
      halfTop = halfNear(1)
    expect(flat, `${id}: the windshield is not one plane`).toBeLessThan(PANE_FLAT)
    for (const { part, tag } of wipers) {
      const points = pointsOf(part, into)
      const off = points.map((p) => p.clone().sub(centre).dot(normal))
      const high = Math.max(...points.map((p) => (p.dot(up) - foot) / span))
      const where = `${id}: wiper ${tag.arm} (${part.name || (part as THREE.Mesh).geometry.type})`
      expect(Math.max(...off), `${where} stands off the glass`).toBeLessThanOrEqual(MOST_OFF_GLASS)
      expect(Math.min(...off), `${where} sinks into the glass`).toBeGreaterThanOrEqual(-MOST_INTO_GLASS)
      expect(high, `${where} climbs across the pane`).toBeLessThanOrEqual(HIGHEST_ON_PANE)
      const past = Math.max(...points.map((p) => Math.abs(p.z) - (halfFoot + (halfTop - halfFoot) * ((p.dot(up) - foot) / span))))
      expect(past, `${where} reaches past the side of the pane`).toBeLessThanOrEqual(MOST_PAST_SIDE)
    }
  })
})
