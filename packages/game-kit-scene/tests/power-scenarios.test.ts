// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { DestructionEvent } from '@adatechnology/game-contracts'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import { DEFAULT_MODULAR_SUPPORTS, createUrban } from '@adatechnology/game-urban'
import type { CityPlanInput } from '@adatechnology/game-urban'
import type { GeneratedNetworks } from '@adatechnology/game-urban/networks'
import { createUrbanThree } from '@adatechnology/game-urban-three'

import { attachPowerNetworks, attachStreet, composeCity, composeHighway, composeNeighborhood } from '../src'
import type { StreetSpec } from '../src'
import { makeWorld } from './world-helpers'

/** The scenarios of the map's power (spec 028, T4.3), each on a real kit world: a blow of the world, the poles it reaches and who is left without power. */

const modularPoles = new Map(DEFAULT_MODULAR_SUPPORTS.map((spec) => [spec.id, spec]))
const town = (lines: CityPlanInput['lines']): CityPlanInput => ({ id: 'scenario', scale: 'town', size: [300, 300], districts: [{ id: 'centre', kind: 'commercial_center', rect: [-150, -150, 150, 150] }], lines })
const eastStreet = { id: 'east', kind: 'street', width: 10, points: [[0, 0], [90, 0]] } as const
const eastLots = [{ id: 'lot_1', rect: [22, -25, 34, -7] }, { id: 'lot_2', rect: [62, -25, 74, -7] }] as const

/** Draws the networks in a kit world and puts the map's power on it; the houses report who has power. */
async function attach(generated: GeneratedNetworks, bounds: readonly [number, number, number, number] = [-100, -30, 100, 30]) {
  const world = await makeWorld({ bounds: [...bounds], ground: { surface: 'lawn', zones: [{ rect: [bounds[0], -8, bounds[2], 8], surface: 'sidewalk' }, { rect: [bounds[0], -5, bounds[2], 5], surface: 'road' }] } })
  const drawn = createUrbanThree(THREE, { lights: world.lights }).drawNetworks(generated.networks, { isNight: true, modularPoles: createUrban().modularPoles })
  world.view.scene.add(drawn.root)
  const lots = new Map<string, boolean>()
  const houses = { setLotWater: () => true, setLotGrid: (lot: string, on: boolean) => (lots.set(lot, on), true) }
  const pack = attachPowerNetworks(world, { THREE, generated, drawn, modularPoles, houses, lamps: drawn })
  return { world, pack, lots, houses, drawn }
}

/** What the world told about the parts, from now on. */
function listen(world: KitWorld, types: readonly DestructionEvent['type'][]): string[] {
  const heard: string[] = []
  world.destruction.world.on('*', (event) => {
    if (types.includes(event.type)) heard.push(`${event.type}:${'part' in event ? event.part : ''}`)
  })
  return heard
}

const step = (world: KitWorld, count: number): void => {
  for (let index = 0; index < count; index++) world.frame.scheduler.advance(1 / 60)
}

/** Where the drawn part is in the world: the middle of its box. */
function centreOf(world: KitWorld, poleId: string, partId: string): [number, number, number] {
  const root = world.view.scene.getObjectByName(`pole:${poleId}`)!
  root.updateMatrixWorld(true)
  const at = new THREE.Vector3()
  root.traverse((child) => {
    if (child.userData.destructionPart === partId) new THREE.Box3().setFromObject(child).getCenter(at)
  })
  return [at.x, at.y, at.z]
}

describe('a shot at an insulator', () => {
  it('cuts the line at that pole and puts out what hangs past it, and nothing else', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const { world, pack, lots } = await attach(generated)
    const handle = pack.promotion.promotePole('pole:east:03', true)!
    const insulator = handle.partIds.find((id) => id.includes('insulator'))!
    expect([pack.runtime.isLotPowered('lot_1'), pack.runtime.isLotPowered('lot_2')]).toEqual([true, true])
    const heard = listen(world, ['fracture', 'detach'])
    // a rifle round on the ceramic: it breaks, the insulator comes off the crossarm and the conductors it held let go
    world.destruction.world.hitPart(handle.id, insulator, { type: 'ballistic', point: centreOf(world, 'pole:east:03', insulator), direction: [0, 0, 1], energy: 3500, caliber: 7.62, mass: 9.7 })
    expect(heard).toContain(`fracture:${insulator}`)
    expect(lots.get('lot_2')).toBe(false)
    expect(lots.has('lot_1')).toBe(false)
    expect([pack.runtime.isNodePowered('pole:east:01'), pack.runtime.isNodePowered('pole:east:02'), pack.runtime.isNodePowered('pole:east:03'), pack.runtime.isNodePowered('pole:east:04')]).toEqual([true, true, false, false])
    // the pole itself stands: only its insulator came off
    expect(world.destruction.world.part(handle.id, 'mast')?.status).not.toBe('broken')
    pack.dispose()
  })
})

describe('a vehicle against a pole', () => {
  // a car of 1.5 t at 54 km/h
  const CRASH_J = 0.5 * 1500 * 15 * 15

  it('breaks a concrete pole at the mast and bares its rebar, and the pole goes down with its wires', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const { world, pack, lots } = await attach(generated)
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    const handle = pack.promotion.promotePole(pole.id, true)!
    const heard = listen(world, ['chip', 'expose', 'collapse'])
    world.destruction.world.hitPart(handle.id, 'mast', { type: 'blunt', point: [pole.at[0], 0.8, pole.at[2]], direction: [-1, 0, 0], energy: CRASH_J, radius: 0.4 })
    // the blow crushes the mast where the car struck it (`crushMember`), it does not strip it whole: a chip, no fracture (owner's decision of 2026-12-19, "local cut everywhere")
    expect(heard).toContain('chip:mast')
    expect(heard).toContain('expose:mast')
    expect(heard.some((entry) => entry.startsWith('collapse'))).toBe(true)
    step(world, 120)
    expect(pack.port.isSleeping(handle)).toBe(false)
    // what hangs from it is out: the lots past it, and the cord of the span it pulled is a live one
    expect(lots.get('lot_2')).toBe(false)
    expect(pack.promotion.activeSpanCount()).toBeGreaterThan(0)
    pack.dispose()
  })

  it('bends a steel pole at the mast instead of cutting it, and the pole leans over its wires', async () => {
    const generated = composeCity({ plan: town([eastStreet]), lots: eastLots, seed: 9, power: { lines: { east: 'overhead' } } })
    const { world, pack, lots } = await attach(generated)
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    const handle = pack.promotion.promotePole(pole.id, true)!
    const heard = listen(world, ['bend', 'fracture', 'expose'])
    world.destruction.world.hitPart(handle.id, 'mast_shaft', { type: 'blunt', point: [pole.at[0], 0.8, pole.at[2]], direction: [0, 0, 1], energy: CRASH_J, radius: 0.4 })
    expect(heard).toContain('bend:mast_shaft')
    expect(heard.some((entry) => entry.startsWith('expose'))).toBe(false)
    step(world, 120)
    expect(lots.get('lot_2')).toBe(false)
    pack.dispose()
  })
})

describe('a blast', () => {
  it('reaches the poles still drawn as instances: they come into the world and take the same hit', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const { world, pack, lots } = await attach(generated)
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    expect(world.destruction.world.has(`net:${pole.id}`)).toBe(false)
    const heard = listen(world, ['fracture', 'chip', 'collapse'])
    // 20 MJ at the foot of a pole nothing has touched: it is no object of the world yet. A plain `explode` tells the world's listeners nothing, the host tells the power
    world.destruction.world.explode([pole.at[0], 0.5, pole.at[2]], 2e7, 6)
    pack.blast({ point: [pole.at[0], 0.5, pole.at[2]], energy: 2e7, radius: 6 })
    step(world, 2)
    expect(world.destruction.world.has(`net:${pole.id}`)).toBe(true)
    // the concrete of its mast, cast in blocks round its cage, breaks out at the charge (a `chip` of the blocks; a part of no blocks fractures) and what stood above comes down
    expect(heard.some((entry) => entry.startsWith('fracture') || entry.startsWith('chip'))).toBe(true)
    expect(heard.some((entry) => entry.startsWith('collapse'))).toBe(true)
    expect(lots.get('lot_2')).toBe(false)
    // the poles out of its radius stay instances
    expect(world.destruction.world.has('net:pole:east:01')).toBe(false)
    // and the blast the pole's own hit makes is not asked again, step after step
    const parts = pack.promotion.awakeCount()
    step(world, 30)
    expect(world.destruction.world.has('net:pole:east:01')).toBe(false)
    expect(pack.promotion.awakeCount()).toBeLessThanOrEqual(Math.max(parts, 1))
    pack.dispose()
  })

  // The owner's decision (2026-12-16): the bars a charge bares and does not cut are left bowed by its impulse (N. Jones, Structural Impact, Cambridge 1989, ch. 7, the
  // clamped beam under an impulsive velocity: λ = m·V₀²·L²/(M₀·H)) and a bowed bar buckles sooner (Perry-Robertson, Timoshenko & Gere 1961, 1.11; EN 1993-1-1
  // 6.3.1.2). One 0.76 kg charge on the face of the mast cuts the bars of that face and bares and bows those of the far side: bowed, they no longer hold the top
  // pressed, and it comes down with the first charge (before the decision a second charge on the far side was needed).
  it('a C4 charge on one face of a spun concrete pole cuts the bars of that face and bows those of the far side, which buckle under the top: it lies on the ground in 12 s', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const { world, pack } = await attach(generated)
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    pack.promotion.promotePole(pole.id, true)
    step(world, 30)
    // the charge goes on the face of the mast where the player sets it, 1.5 m up (game-weapons `c4`: 345.6 kJ, 0.76 kg of TNT)
    const [face] = world.destruction.world.shoot([pole.at[0], 1.5, pole.at[2] - 6], [0, 0, 1], 3500, 7.62, 'test', { penetration: { concrete: 120 } })
    expect(face?.object).toBe(`net:${pole.id}`)
    const at = face!.point as [number, number, number]
    const moments: number[] = []
    world.destruction.world.on('yield', (event) => {
      if (event.type === 'yield') moments.push(event.moment)
    })
    const report = world.destruction.world.explode(at, 345600, 18, 'test', { charge: { tnt: 0.76 } })
    world.destruction.renderer.explode(at, 345600, 18, { report })
    // the top stretch of the mast (the one with the highest number, `castInStretches`) wherever it is drawn now: on the pole, or on the piece that broke off it
    let last = 0
    world.view.scene.traverse((child) => {
      const match = /^mast_(\d+)$/.exec(String(child.userData.destructionPart ?? ''))
      if (match) last = Math.max(last, Number(match[1]))
    })
    const topStretch = `mast_${last}`
    const top = (): number => {
      let y = Number.NaN
      world.view.scene.updateMatrixWorld(true)
      world.view.scene.traverse((child) => {
        if (child.userData.destructionPart !== topStretch || !(child as THREE.Mesh).isMesh) return
        const at = new THREE.Box3().setFromObject(child).getCenter(new THREE.Vector3())
        if (Math.hypot(at.x - pole.at[0], at.z - pole.at[2]) < 12) y = at.y
      })
      return y
    }
    const standing = top()
    expect(standing).toBeGreaterThan(8)
    // the pole is a tube (`SPUN_POLE_WALL`), its bars round the middle of its wall: the charge cuts those within its reach of the face it is on (FM 5-250, 16 cm); the
    // bars of the far side, bared and bowed some centimetres, hold nothing pressed under the top any more (`barsMoment` 0) and it comes down
    expect(moments.length).toBeGreaterThan(0)
    expect(moments.at(-1)).toBe(0)
    step(world, 360)
    expect(top(), 'the top of the pole lies low, not standing on its bowed bars').toBeLessThan(3)
    pack.dispose()
  })

  // The street room's report (2026-12-16): 30 rounds at 1 m and a C4 charge on each face of the mast, and the pieces it left read as gone under the ground (the
  // piece of `mast_1` and the cut of `mast` at y -1.01, the insulators at -7.7). Those were the origins of the objects the pole split into, which keep the pole's
  // frame (`splitInto`), not where their parts are: the parts lie on the crater the two charges dug (0.7 m deep under the foot), none of them in it.
  it('after a burst and a C4 charge on each face, no part of the pole ends under the ground, the crater the charges dug included', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const { world, pack } = await attach(generated)
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    pack.promotion.promotePole(pole.id, true)
    step(world, 30)
    const [x, , z] = pole.at
    for (let shot = 0; shot < 30; shot++) world.destruction.world.shoot([x + 0.04 * ((shot % 5) - 2), 1 + 0.01 * (shot % 3), z - 5], [0, 0, 1], 2000, 7.62, 'test')
    step(world, 240)
    for (const side of [-1, 1]) {
      const at: [number, number, number] = [x, 1, z + side * 0.25]
      const report = world.destruction.world.explode(at, 345600, 18, 'test', { charge: { tnt: 0.76 } })
      world.destruction.renderer.explode(at, 345600, 18, { report })
      step(world, 600)
    }
    world.view.scene.updateMatrixWorld(true)
    const vertex = new THREE.Vector3()
    const place = new THREE.Matrix4()
    let deepest = 0
    let parts = 0
    let crater = 0
    world.view.scene.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh || !mesh.visible || !child.userData.destructionPart) return
      const position = mesh.geometry.getAttribute('position')
      let near = false
      // (a part drawn as instances, the mask rings of a cut tube, stands where each instance's matrix puts it, not where its unit geometry lies)
      const instanced = mesh as unknown as THREE.InstancedMesh
      const places = instanced.isInstancedMesh ? Array.from({ length: instanced.count }, (_, slot) => (instanced.getMatrixAt(slot, place), place.clone().premultiply(mesh.matrixWorld))) : [mesh.matrixWorld]
      for (const matrix of places) {
        for (let index = 0; index < position.count; index++) {
          vertex.fromBufferAttribute(position, index).applyMatrix4(matrix)
          if (Math.hypot(vertex.x - x, vertex.z - z) > 12) continue
          near = true
          const ground = world.ground.at(vertex.x, vertex.z)
          crater = Math.min(crater, ground)
          deepest = Math.max(deepest, ground - vertex.y)
        }
      }
      if (near) parts++
    })
    expect(parts).toBeGreaterThan(10)
    expect(crater, 'the charges dug a crater under the foot').toBeLessThan(-0.3)
    expect(deepest, 'how far the lowest corner of a part is under the ground there').toBeLessThan(0.02)
    pack.dispose()
  })
})

describe('a blast the world tells of', () => {
  it('reaches the instanced poles with no call of the host', async () => {
    const generated = composeNeighborhood({ plan: town([eastStreet]), lots: eastLots, seed: 9 })
    const { world, pack, lots } = await attach(generated)
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:03')!
    // a blast with its shelter on tells the world's listeners where it went off and how hard
    world.destruction.world.explode([pole.at[0], 0.5, pole.at[2]], 2e7, 6, undefined, { shelter: true })
    step(world, 2)
    expect(world.destruction.world.has(`net:${pole.id}`)).toBe(true)
    expect(lots.get('lot_2')).toBe(false)
    expect(world.destruction.world.has('net:pole:east:01')).toBe(false)
    pack.dispose()
  })
})

describe('a crater over the duct bank', () => {
  const STREET: StreetSpec = { id: 'main', frame: { x0: -90, x1: 90, axisZ: 0, halfRoad: 5, sidewalk: 2.5 }, inlets: [], driveways: [], downspouts: [], districtKind: 'commercial_center' }

  it('cuts the buried ducts next to the sewer and puts out the street, its lots and its signals, while a solar lamp stays lit', async () => {
    const centre = composeCity({ plan: town([{ id: 'main', kind: 'street', width: 10, points: [[-90, 0], [90, 0]] }]), lots: [{ id: 'lot_a', rect: [22, -25, 34, -7] }, { id: 'lot_b', rect: [-34, -25, -22, -7] }], seed: 9 })
    // a solar lamp on the corner, off the grid (what a village puts on its junctions)
    const solar = [{ id: 'solar:corner', kind: 'pole', at: [40, 0, -8], carries: ['lighting'], spec: 'solar_lamp_7m', offGrid: true }, { id: 'solar:corner:light', kind: 'light', at: [40, 6.5, -8], carries: ['lighting'], offGrid: true }] as const
    const generated: GeneratedNetworks = { ...centre, networks: { ...centre.networks, nodes: [...centre.networks.nodes, ...solar], edges: [...centre.networks.edges, { id: 'solar:corner:feed', kind: 'light_feed', from: 'solar:corner', to: 'solar:corner:light', sag: 0, conductors: 2 }] } }
    const { world, pack, lots, houses, drawn } = await attach(generated)
    const street = attachStreet(world, { THREE, generated, streets: [STREET], houses, lamps: drawn, power: pack.grid, seed: 1, vehicles: false, options: { runoff: false, parking: false } })
    const signal = generated.networks.nodes.find((node) => node.kind === 'signal')!
    expect([pack.runtime.isLotPowered('lot_a'), pack.runtime.isLotPowered('lot_b'), pack.equipment.aspectOf(signal.id)]).toEqual([true, true, 'green'])
    // the ducts and the pipes of the street are buried in the same ground
    const ducts = street.sewers!.buried.pipes.filter((pipe) => pipe.kind === 'mv_duct')
    expect(ducts.length).toBeGreaterThan(0)
    expect(street.sewers!.buried.pipes.some((pipe) => pipe.kind.includes('sewer'))).toBe(true)
    const duct = ducts[0]!
    world.ground.showBlow(world.ground.terrain.strike('explosive', { x: (duct.from[0] + duct.to[0]) / 2, z: (duct.from[2] + duct.to[2]) / 2, energy: 1e8 }))
    step(world, 2)
    expect(street.leaks!.events.some((event) => event.type === 'network_outage')).toBe(true)
    expect([lots.get('lot_a'), lots.get('lot_b')]).toEqual([false, false])
    expect(pack.equipment.aspectOf(signal.id)).toBe('off')
    expect(pack.runtime.isNodePowered('solar:corner:light')).toBe(true)
    street.dispose()
    pack.dispose()
  })
})

describe('a charge on a transmission tower', () => {
  it('brings the lattice down in steps and cuts the line it carried', async () => {
    const generated = composeHighway({ plan: { ...town([{ id: 'hv', kind: 'transmission', width: 30, points: [[-250, 0], [250, 0]] }]), size: [600, 300] }, lots: [], seed: 4, voltage: '230kV' })
    const { world, pack } = await attach(generated, [-300, -100, 300, 100])
    const tower = generated.networks.nodes.find((node) => node.id === 'hv:tower:1')!
    const handle = pack.promotion.promotePole(tower.id, true)!
    const leg = handle.partIds.find((id) => id.includes('bay_1_leg'))!
    const heard = listen(world, ['collapse', 'detach'])
    expect(pack.runtime.isNodePowered(tower.id)).toBe(true)
    // one leg of the first bay cut by a charge: the bays above lose their feet one after another
    world.destruction.world.hitPart(handle.id, leg, { type: 'explosive', point: [tower.at[0], 1, tower.at[2]], energy: 5e6, radius: 3 })
    step(world, 120)
    expect(heard.filter((entry) => entry.startsWith('collapse')).length).toBeGreaterThan(1)
    expect(heard.filter((entry) => entry.startsWith('detach')).length).toBeGreaterThan(1)
    expect(pack.runtime.isNodePowered(tower.id)).toBe(false)
    pack.dispose()
  })
})
