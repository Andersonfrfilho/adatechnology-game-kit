import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { makeRoom } from './helpers'
import { householdArea, runFor } from './support/household-room'

const waterOf = (room: ReturnType<typeof makeRoom>) => {
  const found: Array<{ vessel: string; visible: boolean }> = []
  room.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.userData?.material === 'water') found.push({ vessel: String(o.userData.destructionPart), visible: o.visible })
  })
  return found
}

describe('the water of a vessel is part of the vessel (no solid of its own) and drains when the vessel is lost', () => {
  it('fountain: breaking the upper bowl drains its water and leaves the basin full; no part of it is a slab of water', async () => {
    const area = await householdArea()
    const r = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    r.loadModule(area)
    const s = r.spawn('fountain', [0, 0, -8], 0)
    runFor(r, 0.1)
    const parts = r.world.state(s.objectId)!.parts
    // the cast body is concrete and the water takes no part of its own: the parts are the basin, the pedestal, the upper bowl, the column, the nozzle, the box and the rocker
    expect(parts.filter((p) => p.material === 'stone')).toEqual([])
    expect(parts).toHaveLength(7)
    const [basin, upper] = ['concrete', 'concrete_2']
    expect(waterOf(r).map((w) => w.vessel).sort()).toEqual([basin, upper])
    for (let i = 0; i < 60 && r.world.part(s.objectId, upper)?.status !== 'broken'; i++) {
      r.world.shoot([0.3, 2.3, -8], [0, -1, 0], 2045, 7.62)
      runFor(r, 1 / 60)
    }
    runFor(r, 0.5)
    expect(r.world.part(s.objectId, upper)?.status).toBe('broken')
    expect(waterOf(r)).toEqual([
      { vessel: basin, visible: true },
      { vessel: upper, visible: false },
    ])
    r.dispose()
  }, 60000)

  it('well: a blast that breaks the curb and the trough drains the shaft and the trough; the bucket on its rope keeps its water', async () => {
    const area = await householdArea()
    const r = makeRoom({ scenery: { target_wall: null, table: null, shelf: null } })
    r.loadModule(area)
    r.spawn('well', [0, 0, -8], 0)
    runFor(r, 0.1)
    const before = waterOf(r)
    expect(before.map((w) => w.vessel).sort()).toEqual(['bucket', 'stone', 'wood_soft_9'])
    expect(before.every((w) => w.visible)).toBe(true)
    const c4 = r.arsenal.explosives.get('c4')!
    r.world.explode([0, 0.35, -8 + 1.1], c4.energy ?? 200000, Math.max(c4.lethalRadius ?? 5, c4.injuryRadius ?? 10), 'player', { ...r.blast(), charge: { tnt: c4.tnt ?? 0.57 } })
    runFor(r, 1)
    expect(r.world.ids().length, 'the curb came apart').toBeGreaterThan(8)
    const after = waterOf(r)
    expect(after.filter((w) => w.vessel !== 'bucket').map((w) => w.visible)).toEqual([false, false])
    expect(after.find((w) => w.vessel === 'bucket')?.visible).toBe(true)
    r.dispose()
  }, 60000)
})
