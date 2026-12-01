import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Hit } from '@adatechnology/game-contracts'
import { buildVehicleItem, createVehicleDestructible, trackCabinEnclosure } from '../src'
import { createSurfaceSnapshot } from '../src/surface-snapshot'
import { makeKit } from './helpers/kit'

/**
 * A parked vehicle asks for nothing a frame (CLAUDE.md §15: a frame's loop walks only what is awake, and works out again only what changed). Each case here
 * was a cost every parked car paid every frame: exhaust smoke with the engine off (and a ray of the host's air per puff), the list of drawn meshes filled
 * again for every ray, the cabin worked out again for the host's smoke, and a new list of events.
 */
function make(key = 'proto') {
  const kit = makeKit({ locale: 'en' })
  const item = buildVehicleItem(kit, key)
  const scene = new THREE.Scene()
  scene.add(item.root)
  const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_1`, frame: item.root })
  return { kit, item, d }
}

const seconds = (d: { update?: (dt: number) => unknown }, time: number): void => {
  for (let t = 0; t < time; t += 1 / 30) d.update!(1 / 30)
}

describe('a parked vehicle costs nothing a frame', () => {
  it('gives no exhaust smoke until its engine runs, and stops when it is turned off', () => {
    const { item, d } = make()
    const c = item.vehicle
    // the puffs the kit drew while it built the vehicle idling fade out
    seconds(d, 6)
    expect(c.engineRunning).toBe(false)
    expect(c.particles.length).toBe(0)
    seconds(d, 3)
    expect(c.particles.length).toBe(0)
    c.engineRunning = true
    seconds(d, 2)
    expect(c.particles.length).toBeGreaterThan(0)
    c.engineRunning = false
    seconds(d, 6)
    expect(c.particles.length).toBe(0)
  })

  it('hands the same (empty) list of events frame after frame, and a new one only when something happened', () => {
    const { d } = make()
    seconds(d, 1)
    const first = d.update!(1 / 30)
    const second = d.update!(1 / 30)
    expect(first).toEqual([])
    expect(second).toBe(first)
  })

  it('keeps the mechanical status until a part changes', () => {
    const { d } = make()
    seconds(d, 0.5)
    expect(d.status().canStart).toBe(true)
    const at = d.partWorldCenter('engine')
    const hit: Hit = { type: 'blunt', point: at, part: 'engine', energy: 5e6, direction: [0, -1, 0] }
    d.hit(hit)
    d.update!(1 / 30)
    expect(d.status().canStart).toBe(false)
    expect(d.vehicle.engineHealth).toBe(0)
  })

  it('works the cabin out again only when the vehicle moved, a door swung or a part changed', () => {
    const { item, d } = make()
    const cabin = trackCabinEnclosure(d, { frame: item.root })
    const first = cabin.current()
    expect(first).toBeTruthy()
    expect(cabin.changed).toBe(true)
    expect(cabin.current()).toBe(first)
    expect(cabin.changed).toBe(false)
    // the car moved
    item.root.position.x += 2
    const moved = cabin.current()!
    expect(cabin.changed).toBe(true)
    expect(moved.center[0]).toBeCloseTo(first!.center[0] + 2, 6)
    expect(cabin.current()).toBe(moved)
    // a door swung open
    const door = d.model.parts.find((p) => p.role === 'door')!
    item.vehicle.vehicle.getObjectByName(door.id)!.rotation.y = 0.9
    const open = cabin.current()!
    expect(cabin.changed).toBe(true)
    expect((open.openings ?? []).length).toBeGreaterThan((moved.openings ?? []).length)
    expect(cabin.current()).toBe(open)
    // a window shot out
    const glass = d.model.parts.find((p) => p.role === 'glass')!
    d.hit({ type: 'blunt', point: d.partWorldCenter(glass.id), part: glass.id, energy: 5e5, direction: [0, 0, -1] })
    cabin.current()
    expect(cabin.changed).toBe(true)
  })

  it('a ray into the drawn meshes reads the list kept from the last ray: the same meshes, less one that was hidden, all of them again when it shows', () => {
    const { item } = make()
    const snapshot = createSurfaceSnapshot(THREE, item.vehicle.vehicle, (o) => o.visible)
    const first = snapshot.refresh()
    const meshes = [...first]
    expect(meshes.length).toBeGreaterThan(50)
    // the list is written over in place (emptied and filled again, its store was made anew for every ray: `frame-cost.json` holds the bytes)
    for (let i = 0; i < 5; i++) expect(snapshot.refresh()).toBe(first)
    expect([...first]).toEqual(meshes)
    // a mesh hidden leaves the list, and comes back
    meshes[10]!.visible = false
    expect(snapshot.refresh().length).toBe(meshes.length - 1)
    meshes[10]!.visible = true
    expect([...snapshot.refresh()]).toEqual(meshes)
  })
})
