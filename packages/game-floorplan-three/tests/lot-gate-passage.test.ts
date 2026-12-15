import { engine } from '@adatechnology/game-floorplan'
import { register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerRural } from '@adatechnology/game-floorplan-rural'
import { describe, expect, it } from 'vitest'

import { THREE, houseOf, planOf } from './helpers/houses'

// Every gate of the lot, open, lets a person standing walk through, and a garage's lets a car of the fleet in: nothing drawn (the leaf, its guides, the
// motor, the pillars) and no collider stands in the passage.

/** Radius of the walking body, and the heights it fills: from over what it steps on to the headroom the room asks (a 1.8 m person). */
const BODY_RADIUS = 0.3
const BODY = { from: 0.12, to: 1.9 }
/** The fleet's cars and pickups reach 2.03 m high and 1.9 m wide. */
const CAR = { height: 2.05, halfWidth: 1, from: 0.45 }
/** How far out of the wall and into the lot the passage is kept clear: past where the open leaf lies. */
const OUT = 1
const IN = 2.6

const ROOFED = ['single_storey_a', 'townhouse', 'mid_modern_single_storey', 'mid_modern_townhouse', 'high_end_contemporary', 'mansion', 'budget_semi_detached', 'market', 'pharmacy']
const OTHERS = ['wood_frame_house', 'log_cabin', 'a_frame_chalet', 'shack', 'campsite', 'triage_tent']

type Plan = ReturnType<typeof planOf>
type Gate = NonNullable<Plan['lot']>['gates'][number]

/** The names of what is drawn inside `volume`. */
function drawnIn(group: THREE.Object3D, volume: THREE.Box3): string[] {
  const out = new Set<string>()
  const triangle = new THREE.Triangle()
  group.updateMatrixWorld(true)
  group.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    for (let n: THREE.Object3D | null = mesh; n; n = n.parent) if (!n.visible) return
    const positions = mesh.geometry.attributes.position!
    const index = mesh.geometry.index
    const total = index ? index.count : positions.count
    for (let i = 0; i < total; i += 3) {
      ;[triangle.a, triangle.b, triangle.c].forEach((corner, k) => corner.fromBufferAttribute(positions, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld))
      if (triangle.getArea() > 1e-8 && volume.intersectsTriangle(triangle)) out.add(`${mesh.name} at y ${Math.min(triangle.a.y, triangle.b.y, triangle.c.y).toFixed(2)}`)
    }
  })
  return [...out]
}

/** How far into the lot a front gate's passage is checked: never into the building behind it (it starts at v = 0, and a porch or a door stands before it). */
const depthOf = (gate: Gate): number => (gate.v < 0 ? Math.min(IN, -gate.v - 1) : IN)

const passage = (gate: Gate, inward: number, halfWidth: number, from: number, to: number): THREE.Box3 =>
  new THREE.Box3().setFromPoints([new THREE.Vector3(gate.u - halfWidth, from, gate.v - inward * OUT), new THREE.Vector3(gate.u + halfWidth, to, gate.v + inward * depthOf(gate))])

function faultsOf(plan: Plan): string[] {
  const lot = plan.lot
  if (!lot?.gates.length) return []
  const { house } = houseOf(plan)
  const faults: string[] = []
  for (const gate of lot.gates) {
    // one open at a time and the rest closed: then all of them open together
    for (const other of lot.gates) house.parts[`ix:gate:${other.id}`]!.opens(other === gate ? 1 : 0)
    const inward = (lot.rect[1] + lot.rect[3]) / 2 >= gate.v ? 1 : -1
    const label = `${gate.model} gate ${gate.id}`
    for (const what of drawnIn(house.group, passage(gate, inward, BODY_RADIUS, BODY.from, BODY.to))) faults.push(`${label}: a person meets ${what}`)
    if (gate.type === 'garage') for (const what of drawnIn(house.group, passage(gate, inward, CAR.halfWidth, CAR.from, CAR.height))) faults.push(`${label}: a car meets ${what}`)
    for (const c of house.colliders) {
      if (c.off || !('x0' in c)) continue
      const [u, z0, z1] = [gate.u, Math.min(gate.v - OUT, gate.v + inward * OUT), Math.max(gate.v + OUT, gate.v - OUT)]
      if (c.x0 < u + BODY_RADIUS && c.x1 > u - BODY_RADIUS && c.z0 < z1 && c.z1 > z0) faults.push(`${label}: the body stops at a ${c.type}`)
    }
  }
  for (const gate of lot.gates) house.parts[`ix:gate:${gate.id}`]!.opens(1)
  const inward = (lot.rect[1] + lot.rect[3]) / 2 >= lot.gates[0]!.v ? 1 : -1
  for (const gate of lot.gates.filter((g) => g.side === lot.gates[0]!.side)) for (const what of drawnIn(house.group, passage(gate, inward, BODY_RADIUS, BODY.from, BODY.to))) faults.push(`all open, gate ${gate.id}: a person meets ${what}`)
  return faults
}

describe('the open gates of a lot', () => {
  const plans = (): [string, Plan][] => {
    planOf('single_storey_a', 1)
    registerRural(engine)
    registerPostApocalyptic(engine)
    return [...ROOFED, ...OTHERS].flatMap((template) => [1, 2, 3].map((seed): [string, Plan] => [`${template} seed ${seed}`, planOf(template, seed)]))
  }

  it('let a person standing walk through, out and in, and a garage one lets a car in, on every typology and kind of gate', () => {
    const models = new Set<string>()
    const faults: string[] = []
    for (const [label, plan] of plans()) {
      for (const gate of plan.lot?.gates ?? []) models.add(gate.model)
      faults.push(...faultsOf(plan).map((fault) => `${label}: ${fault}`))
    }
    expect([...models].sort()).toEqual(['pedestrian', 'sliding', 'tilting'])
    expect(faults).toEqual([])
  }, 120_000)

  it('hang on the pillars of the lot wall, with no second pillar round them', () => {
    const plan = planOf('single_storey_a', 1)
    const { house } = houseOf(plan)
    const parts = house.structure.parts.map((part) => part.id)
    expect(parts.filter((id) => id.startsWith('gate_post'))).toEqual([])
    for (const gate of plan.lot!.gates) {
      for (const side of ['a', 'b']) expect(house.structure.meshesOf(`lot_column_gate_${gate.id}_${side}`).length).toBeGreaterThan(0)
    }
  })
})

it('turns the spindle and runs the nut up it as a tilt-up gate opens', () => {
  const plan = planOf('single_storey_a', 1)
  const { house } = houseOf(plan)
  const gate = plan.lot!.gates.find((g) => g.type === 'garage')!
  const leaf = house.parts[`ix:gate:${gate.id}`]!
  const part = (name: string) => (leaf.def as { links: { name: string; inner: InstanceType<typeof THREE.Object3D> }[] }).links.find((p) => p.name.endsWith(name))!.inner
  const screw = part(':screw'), nut = part(':nut')
  expect([screw.rotation.y, nut.position.y]).toEqual([0, 0])
  leaf.opens(1)
  expect(Math.abs(screw.rotation.y)).toBeGreaterThan(2 * Math.PI * 5)
  expect(nut.position.y).toBeGreaterThan(0.5)
})

it('sizes the counterweights of a tilt-up gate for its leaf: what they give going down is what the leaf takes going up', () => {
  const plan = planOf('single_storey_a', 1)
  const { house } = houseOf(plan)
  const gate = plan.lot!.gates.find((g) => g.type === 'garage')!
  const leaf = house.parts[`ix:gate:${gate.id}`]!
  leaf.opens(0)
  const links = (leaf.def as { links: { name: string; inner: InstanceType<typeof THREE.Object3D> }[] }).links
  const weights = links.filter((p) => p.name.endsWith(':weight')).map((p) => p.inner)
  expect(weights).toHaveLength(2)
  house.group.updateMatrixWorld(true)
  const sizes = weights.map((w) => new THREE.Box3().setFromObject(w).getSize(new THREE.Vector3()))
  leaf.opens(1)
  house.group.updateMatrixWorld(true)
  const given = weights.reduce((sum, w, i) => sum + sizes[i]!.x * sizes[i]!.y * sizes[i]!.z * 7850 * -w.position.y, 0)
  // the leaf (80 kg in the destruction world) turns on the axle at its top: its middle comes up half its height, 2.2 m
  const taken = 80 * (2.2 / 2)
  expect(given / taken).toBeGreaterThan(0.9)
  expect(given / taken).toBeLessThan(1.1)
  for (const weight of weights) expect(new THREE.Box3().setFromObject(weight).min.y).toBeGreaterThan(0)
})
