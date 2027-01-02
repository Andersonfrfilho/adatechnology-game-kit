// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { engine } from '@adatechnology/game-floorplan'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import { STREET_SECTION_RULES, streetSection } from '@adatechnology/game-urban'

import { defaultParkedVehicles } from '../src'
import { STREET_MAX_CELL, createStreetSite } from '../src/frontage/street-site'
import type { StreetSite } from '../src/frontage/street-site'
import { ROAD_LEVEL, STREET } from '../src/frontage/street-plan'
import { typologies } from './frontage-helpers'
import { makeWorld } from './world-helpers'

const SECTION = streetSection()
const { kerbWidth } = STREET_SECTION_RULES
const TEMPLATE = 'mansion'
const STEP = 0.05

type World = Awaited<ReturnType<typeof makeWorld>>

/** The gutter's strips of the kerb group: the meshes 0.5 m deep (the stones are 0.15 m) that stand on its floor. */
const gutterMeshesOf = (kerbRoot: THREE.Object3D, axisZ: number): THREE.Mesh[] =>
  (kerbRoot.children as THREE.Mesh[]).filter((child) => child.isMesh && child.position.y === 0 && new THREE.Box3().setFromObject(child).getSize(new THREE.Vector3()).z > 0.4 && Math.abs(child.position.z - axisZ) < STREET.width)

/** The street of one typology on a real terrain (`bounds`: a cell of 0.12 m by default, as the houses room), the site's zones laid on it as the area lays them (the last stage). */
async function streetOn(bounds: readonly [number, number, number, number] = [-60, -40, 60, 60], template = TEMPLATE): Promise<{ readonly world: World; readonly site: StreetSite; readonly terrain: World['ground']['terrain'] }> {
  typologies()
  const world = await makeWorld({ bounds: [...bounds] })
  const plan = engine.generate(template, { seed: 3, street: 'network' })
  const depth = Number(plan.d) || 10
  const group = new THREE.Group()
  group.position.set((Number(plan.w) || 10) / 2, 0, depth / 2)
  const site = createStreetSite({ vehicles: defaultParkedVehicles })
  site.watch({ terrain: world.ground.terrain, fluids: world.liquids.fluids, destruction: world.destruction })
  site.build({ THREE, scene: new THREE.Group(), houses: [{ group, plan, width: Number(plan.w) || 10, depth }], locale: 'pt-BR' })
  return { world, site, terrain: world.ground.terrain }
}

describe('the street on the terrain: the road under the sidewalk, the ramp in the sidewalk (C3 of the sidewalk project)', () => {
  it('the road lies a kerb under the sidewalk, and the ground is level on each', async () => {
    const { site, terrain } = await streetOn()
    terrain.setLayout({ surface: 'lawn', zones: [...site.ground(4).zones] })
    const plan = site.plan()!
    const kerb = plan.axisZ - STREET.width / 2
    const x = plan.xRange[0] + 3
    const roadHeight = terrain.heightAt(x, plan.axisZ)
    const sidewalkHeight = terrain.heightAt(x, kerb - STREET.sidewalk / 2)
    expect(sidewalkHeight - roadHeight).toBeCloseTo(SECTION.rules.kerbHeight, 2)
    expect(Math.abs(sidewalkHeight - roadHeight - SECTION.rules.kerbHeight)).toBeLessThan(0.01)
    for (let z = kerb - STREET.sidewalk + 0.3; z < kerb - 0.4; z += 0.25) expect(terrain.heightAt(x, z)).toBeCloseTo(0, 6)
    for (let z = kerb + 0.4; z < kerb + STREET.width - 0.4; z += 0.5) expect(terrain.heightAt(x, z)).toBeCloseTo(ROAD_LEVEL, 6)
    // the same on the far side
    expect(terrain.heightAt(x, kerb + STREET.width + STREET.sidewalk / 2) - roadHeight).toBeCloseTo(SECTION.rules.kerbHeight, 2)
  }, 120000)

  it('a body that walks from the road over the lowered kerb to the garage gate never steps more than 1.5 cm in 5 cm, and a ray from above finds the ground all along', async () => {
    const { site, terrain } = await streetOn()
    terrain.setLayout({ surface: 'lawn', zones: [...site.ground(4).zones] })
    const plan = site.plan()!
    const kerb = plan.axisZ - STREET.width / 2
    const ways = site.parking()!.obstacles.driveways
    expect(ways.length).toBeGreaterThan(0)
    for (const way of ways) {
      const middle = (way.x0 + way.x1) / 2
      let before = terrain.heightAt(middle, kerb + 3)
      for (let z = kerb + 3; z >= kerb - STREET.sidewalk - 0.5; z -= STEP) {
        const height = terrain.heightAt(middle, z)
        expect(Math.abs(height - before), `x ${middle.toFixed(2)} z ${z.toFixed(2)}`).toBeLessThanOrEqual(0.015)
        const ray = terrain.raycast([middle, 1, z], [0, -1, 0], 3)
        expect(ray, `ray at z ${z.toFixed(2)}`).not.toBeNull()
        expect(ray!.point[1]).toBeCloseTo(height, 2)
        before = height
      }
      // the ramp is in the service strip: the free strip beside the lot is the sidewalk's own height, the lane is the road's
      for (let z = kerb - SECTION.serviceWidth - 0.3; z >= kerb - STREET.sidewalk; z -= 0.1) expect(terrain.heightAt(middle, z)).toBeCloseTo(0, 6)
      for (let z = kerb + 0.5; z < kerb + 3; z += 0.5) expect(terrain.heightAt(middle, z)).toBeCloseTo(ROAD_LEVEL, 6)
      // its high edge is the height of the sidewalk behind it, its low edge the road's
      expect(Math.abs(terrain.heightAt(middle, kerb - SECTION.serviceWidth))).toBeLessThan(0.01)
      expect(Math.abs(terrain.heightAt(middle, kerb - kerbWidth) - ROAD_LEVEL)).toBeLessThan(0.01)
    }
  }, 120000)

  it('along the kerb, across the opening and its wings, the ground never steps more than 1.5 cm in 5 cm: no step between the sidewalk and the ramp', async () => {
    const { site, terrain } = await streetOn()
    terrain.setLayout({ surface: 'lawn', zones: [...site.ground(4).zones] })
    const kerb = site.plan()!.axisZ - STREET.width / 2
    const { flare } = SECTION.rules
    for (const way of site.parking()!.obstacles.driveways) {
      for (const across of [kerbWidth + 0.05, (kerbWidth + SECTION.serviceWidth) / 2, SECTION.serviceWidth - 0.1]) {
        let before = terrain.heightAt(way.x0 - flare - 1, kerb - across)
        for (let x = way.x0 - flare - 1; x <= way.x1 + flare + 1; x += STEP) {
          const height = terrain.heightAt(x, kerb - across)
          expect(Math.abs(height - before), `x ${x.toFixed(2)} at ${across.toFixed(2)} from the kerb`).toBeLessThanOrEqual(0.015)
          before = height
        }
      }
    }
  }, 120000)

  it('a terrain cell the ramp cannot be drawn on is refused, not laid in steps', async () => {
    const { site } = await streetOn([-150, -150, 150, 150])
    expect(() => site.ground(4)).toThrow(RangeError)
    expect(STREET_MAX_CELL).toBe(0.2)
  }, 120000)
})

describe('what stands on the road stands at its level', () => {
  it('covers and grates lie at the ground under them, the bays are painted on the road and the parked cars stand on it', async () => {
    const { site } = await streetOn()
    const plan = site.plan()!
    const drawn = site.drawn()!
    for (const piece of drawn.surface.pieces) {
      const onRoad = Math.abs(piece.at[2] - plan.axisZ) < STREET.width / 2
      expect(piece.at[1], `${piece.kind} at z ${piece.at[2].toFixed(2)}`).toBeCloseTo(onRoad ? ROAD_LEVEL : 0, 6)
    }
    const parking = site.parking()!
    expect(parking.drawn.root.position.y).toBe(ROAD_LEVEL)
    expect(parking.cars.length).toBeGreaterThan(0)
  }, 120000)

  it('the kerb stone stands on the road with its top flush with the sidewalk, and the gutter runs the whole length of both kerbs, across the openings of the lowered kerbs, and leaves each inlet room', async () => {
    const { site } = await streetOn()
    const plan = site.plan()!
    const kerbRoot = site.drawn()!.furniture.find((root) => root.name === 'street:kerb')!
    kerbRoot.updateMatrixWorld(true)
    expect(kerbRoot.position.y).toBe(ROAD_LEVEL)
    const gutters = gutterMeshesOf(kerbRoot, plan.axisZ)
    const spans = (side: 0 | 1): [number, number][] =>
      gutters
        .map((mesh) => new THREE.Box3().setFromObject(mesh))
        .filter((box) => (side === 0 ? box.max.z < plan.axisZ : box.min.z > plan.axisZ))
        .map((box): [number, number] => [box.min.x, box.max.x])
        .sort((a, b) => a[0] - b[0])
    const inlets = site.drawn()!.surface.pieces.filter((piece) => piece.kind === 'inlet_grate')
    expect(inlets.length).toBeGreaterThan(0)
    const [x0, x1] = plan.xRange
    for (const side of [0, 1] as const) {
      const runs = spans(side)
      expect(runs.length, `side ${side}`).toBeGreaterThan(0)
      expect(runs[0]![0]).toBeCloseTo(x0, 3)
      expect(runs[runs.length - 1]![1]).toBeCloseTo(x1, 3)
      // continuous but for the grates
      const gaps = runs.slice(1).map((run, index) => [runs[index]![1], run[0]] as const).filter(([from, to]) => to - from > 1e-6)
      for (const [from, to] of gaps) expect(inlets.some((inlet) => inlet.at[0] >= from && inlet.at[0] <= to), `gap ${from.toFixed(2)}..${to.toFixed(2)} is an inlet's`).toBe(true)
      for (const way of site.parking()!.obstacles.driveways) expect(runs.some(([from, to]) => from <= way.x0 && to >= way.x1), `the gutter runs across the driveway ${way.x0.toFixed(2)}`).toBe(true)
    }
  }, 120000)

  it('the kerb with its gutter, the beds\' stones and the bays painted beside them share no coincident face, and the paint does not lie over the gutter (rule 13)', async () => {
    const { site } = await streetOn()
    // every stage drawn: a group of a stage not reached is hidden, and the detector reads only what is drawn
    site.setLevel(30)
    const { furniture } = site.drawn()!
    const kerbRoot = furniture.find((root) => root.name === 'street:kerb')!
    const paint = site.parking()!.drawn.root
    const together = new THREE.Group()
    together.add(kerbRoot.clone(), furniture.find((root) => root.name === 'street:beds')!.clone(), paint.clone())
    together.updateMatrixWorld(true)
    expect(coincidentFacesOf(together as never, { maxHits: Number.POSITIVE_INFINITY }).length).toBe(0)
    // the paint is a decal (polygon offset): the detector leaves it out, so it is asked by its place: no stroke over the concrete of the gutter, which rises to the kerb and would bury it
    kerbRoot.updateMatrixWorld(true)
    paint.updateMatrixWorld(true)
    const gutters = gutterMeshesOf(kerbRoot, site.plan()!.axisZ).map((mesh) => new THREE.Box3().setFromObject(mesh))
    expect(gutters.length).toBeGreaterThan(0)
    expect(paint.children.length).toBeGreaterThan(0)
    for (const stroke of paint.children) {
      const box = new THREE.Box3().setFromObject(stroke)
      for (const gutter of gutters) expect(box.max.x <= gutter.min.x + 1e-6 || box.min.x >= gutter.max.x - 1e-6 || box.max.z <= gutter.min.z + 1e-6 || box.min.z >= gutter.max.z - 1e-6, 'a stroke of paint over the gutter').toBe(true)
    }
  }, 120000)
})
