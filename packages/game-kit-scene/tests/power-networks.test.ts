// @vitest-environment happy-dom
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import type { BoundPoleHandle, DestructibleSpec, PoleBrokenEvent, PoleDestructionPort } from '@adatechnology/game-contracts'
import type { KitWorld } from '@adatechnology/game-kit-defaults/world'
import { DEFAULT_MODULAR_SUPPORTS, createUrban } from '@adatechnology/game-urban'
import { composeCityNetworks } from '@adatechnology/game-urban/networks'
import { buildModularPoleObject, createUrbanThree } from '@adatechnology/game-urban-three'

import { attachPowerNetworks, createKitPoleDestructionPort } from '../src'
import { makeWorld } from './world-helpers'

const modularPoles = new Map(DEFAULT_MODULAR_SUPPORTS.map((spec) => [spec.id, spec]))
const concrete = modularPoles.get('concrete_distribution_double')!

/** A centre whose west street runs its power underground and whose east street runs it on poles: a signal and a camera hang on the first pole of the east. */
const generated = composeCityNetworks({
  plan: {
    id: 'kit_power',
    scale: 'town',
    size: [200, 200],
    districts: [{ id: 'centre', kind: 'commercial_center', rect: [-100, -100, 100, 100] }],
    lines: [
      { id: 'west', kind: 'street', width: 10, points: [[-60, 0], [0, 0]] },
      { id: 'east', kind: 'street', width: 10, points: [[0, 0], [60, 0]] },
    ],
  },
  lots: [
    { id: 'lot_e', rect: [22, -25, 34, -7] },
    { id: 'lot_w', rect: [-34, -25, -22, -7] },
  ],
  seed: 9,
  context: 'urban_center',
  power: { lines: { west: 'underground', east: 'overhead' } },
})

/** Breaks the first insulator of a spawned pole where the world has it: the point of the part in the pole's frame, read through the port. */
function breakInsulator(world: KitWorld, port: PoleDestructionPort, handle: BoundPoleHandle, parts: DestructibleSpec['parts']): string {
  const part = parts.find((entry) => entry.id.includes('insulator'))!
  const at: [number, number, number] = [0, 0, 0]
  expect(port.readPartWorldPoint(handle, part.id, part.position ?? [0, 0, 0], at)).toBe(true)
  world.destruction.world.hitPart(handle.id, part.id, { type: 'blunt', point: at, direction: [1, 0, 0], energy: 500 })
  return part.id
}

describe('createKitPoleDestructionPort', () => {
  it('stands a pole in the kit world, reads its parts where they are drawn and tells what breaks of it', async () => {
    const world = await makeWorld({ bounds: [-30, -30, 30, 30] })
    const port = createKitPoleDestructionPort(THREE, world)
    const ry = Math.PI / 3
    const built = buildModularPoleObject(THREE, concrete, { poleId: 'p', x: 4, y: 0, z: -3, ry })
    world.view.scene.add(built.root)
    const handle = port.spawnPole({ poleId: 'p', spec: built.assembly.destructible, transform: { position: [4, 0, -3], rotationY: ry }, visualRoot: built.root })!
    expect(world.destruction.world.has(handle.id)).toBe(true)
    // a point of the pole's frame is where the drawn pole has it, through any part
    const expected = new THREE.Vector3(0.3, 6, 0.2).applyMatrix4(built.root.matrixWorld)
    const out: [number, number, number] = [0, 0, 0]
    expect(port.readPartWorldPoint(handle, handle.partIds[0]!, [0.3, 6, 0.2], out)).toBe(true)
    expect(out[0]).toBeCloseTo(expected.x, 5)
    expect(out[1]).toBeCloseTo(expected.y, 5)
    expect(out[2]).toBeCloseTo(expected.z, 5)
    // standing, nothing of it moves
    expect(port.isSleeping(handle)).toBe(true)
    // the world breaks an insulator: the listener hears it by the pole's id and the part
    const heard: PoleBrokenEvent[] = []
    port.onEvent(handle, (event) => heard.push(event))
    const insulator = breakInsulator(world, port, handle, built.assembly.destructible.parts)
    expect(heard).toContainEqual(expect.objectContaining({ poleId: 'p', partId: insulator, kind: 'broken' }))
    // what came off is the insulator, not the crossarm it hung on, which still stands
    expect(heard.map((event) => event.partId)).toEqual(heard.map(() => insulator))
    port.dispose(handle)
    expect(world.destruction.world.has(handle.id)).toBe(false)
    port.close()
    built.dispose()
  })

  it('gives a standing part an impulse as the blow it would be on that part were it free (J² / 2m)', async () => {
    const world = await makeWorld({ bounds: [-30, -30, 30, 30] })
    const port = createKitPoleDestructionPort(THREE, world)
    const built = buildModularPoleObject(THREE, concrete, { poleId: 'q', x: 0, y: 0, z: 0 })
    world.view.scene.add(built.root)
    const handle = port.spawnPole({ poleId: 'q', spec: built.assembly.destructible, transform: { position: [0, 0, 0] }, visualRoot: built.root })!
    const partId = handle.partIds.find((id) => id.includes('crossarm'))!
    const mass = world.destruction.world.part(handle.id, partId)!.mass
    const hitPart = vi.spyOn(world.destruction.world, 'hitPart')
    port.applyImpulse(handle, partId, [Math.sqrt(2 * mass * 200), 0, 0], [0, 9, 0])
    expect(hitPart).toHaveBeenCalledTimes(1)
    const [objectId, hitPartId, hit] = hitPart.mock.calls[0]!
    expect([objectId, hitPartId, hit.type, hit.direction]).toEqual([handle.id, partId, 'blunt', [1, 0, 0]])
    expect(hit.energy).toBeCloseTo(200, 6)
    hitPart.mockRestore()
    // closing the port takes its poles out of the world
    port.close()
    expect(world.destruction.world.has(handle.id)).toBe(false)
    built.dispose()
  })
})

describe('attachPowerNetworks', () => {
  async function attach() {
    const world = await makeWorld({ bounds: [-70, -30, 70, 30] })
    const drawn = createUrbanThree(THREE, { lights: world.lights }).drawNetworks(generated.networks, { isNight: true, modularPoles: createUrban().modularPoles })
    world.view.scene.add(drawn.root)
    const lots = new Map<string, boolean>()
    const pack = attachPowerNetworks(world, { THREE, generated, drawn, modularPoles, houses: { setLotGrid: (lot, on) => (lots.set(lot, on), true) } })
    return { world, pack, lots }
  }

  it('promotes a pole into the kit world, and the world breaking it cuts the lot, the signal and the camera past it', async () => {
    const { world, pack, lots } = await attach()
    expect(world.frame.systems().some((system) => system.id === 'kit.powerNetworks')).toBe(true)
    expect(pack.runtime.isLotPowered('lot_e')).toBe(true)
    expect(pack.equipment.aspectOf('signal:kit_power:0')).not.toBe('off')
    const pole = generated.networks.nodes.find((node) => node.id === 'pole:east:01')!
    const handle = pack.promotion.promotePole(pole.id, true)!
    expect(world.destruction.world.has(handle.id)).toBe(true)
    // a charge at its foot: the world breaks the column, and the pole goes down with all it carries
    const heard: PoleBrokenEvent[] = []
    pack.port.onEvent(handle, (event) => heard.push(event))
    world.destruction.world.hit(handle.id, { type: 'explosive', point: [pole.at[0], pole.at[1] + 0.5, pole.at[2]], energy: 2e7, radius: 3 })
    expect(heard).toContainEqual(expect.objectContaining({ poleId: pole.id, kind: 'severed' }))
    expect(pack.runtime.isLotPowered('lot_e')).toBe(false)
    expect(lots.get('lot_e')).toBe(false)
    // the drawn signal and camera follow the grid in the next fixed step; what came off the pole is a piece that falls, and the pole is awake while it does
    world.frame.scheduler.advance(1 / 60)
    world.frame.scheduler.advance(1 / 60)
    expect(pack.port.isSleeping(handle)).toBe(false)
    expect(pack.equipment.aspectOf('signal:kit_power:0')).toBe('off')
    expect(pack.runtime.isNodePowered('cctv:kit_power:0')).toBe(false)
    // the underground street does not hang on the poles
    expect(pack.runtime.isLotPowered('lot_w')).toBe(true)
    pack.dispose()
    expect(world.frame.systems().some((system) => system.id === 'kit.powerNetworks')).toBe(false)
    expect(world.destruction.world.has(handle.id)).toBe(false)
  })

  it('cuts the buried ducts in the same grid: a lot past two cuts comes back only when both are mended', async () => {
    const { pack, lots } = await attach()
    const [first, second] = generated.networks.edges.filter((edge) => (edge.kind === 'mv_duct' || edge.kind === 'lv_duct') && edge.id.includes('box:lot_w')).map((edge) => edge.id)
    expect(first && second).toBeTruthy()
    pack.grid.severEdge(first!)
    pack.grid.severEdge(second!)
    expect(lots.get('lot_w')).toBe(false)
    pack.grid.mendEdge(first!)
    expect(lots.get('lot_w')).toBe(false)
    expect(pack.runtime.isLotPowered('lot_w')).toBe(false)
    pack.grid.mendEdge(second!)
    expect(lots.get('lot_w')).toBe(true)
    pack.dispose()
  })
})
