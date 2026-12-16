import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '../src'
import { makeKit } from './helpers/kit'

/**
 * A tank lit by fire bursts from `update`, and its blast (the kit's `detonate`, a fuse later) is handled there too (`afterBlast`), not by the hit
 * of a blast: what it tears off the car (the doors' skins, the parts hung on them) waits in the consequence queue like the consequences of a blast
 * hit (`consequence-queue.ts`), never done in the frame of the flash (a cut skin there cost ~110 ms of the main thread).
 */
describe('the blast of a tank lit by fire, handled by update', () => {
  it('queues what it detaches, skin before fling, and runs none of it in the frame of the flash', () => {
    const kit = makeKit()
    const item = buildVehicleItem(kit, 'proto')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_after_blast', frame: item.root })
    const q = d.consequences()
    const t = d.partWorldCenter('fuel_tank')
    const spec = d.describe().parts.find((p) => p.id === 'fuel_tank')!
    const low = t[1] - (spec.shape.kind === 'box' ? spec.shape.size[1] / 2 - 0.02 : 0)
    d.hit({ type: 'ballistic', point: [t[0], low, t[2]], direction: [0, 0, -1], energy: 600, caliber: 9 })
    // the update whose kit tick detonates the tank is the frame of the flash; `afterBlast` runs in that same update
    let flash = -1
    for (let i = 0; i < 2000 && flash < 0; i++) {
      d.hit({ type: 'fire', point: t, temperature: 900, radius: 0.5, duration: 0.05 })
      const at = q.now()
      d.update!(1 / 60)
      if (d.vehicle.exploded) flash = at
    }
    expect(flash).toBeGreaterThanOrEqual(0)
    const mine = q.schedule().filter((e) => e.queued >= flash)
    // what the flash's update detached is queued, with a skin ahead of its fling
    expect(mine.length).toBeGreaterThan(0)
    for (const e of mine.filter((x) => x.kind === 'fling')) {
      const skin = mine.find((x) => x.kind === 'skin' && x.key === e.key)
      if (skin) expect(skin.step).toBeLessThan(e.step)
    }
    // and nothing of it ran in that update: the queue still holds it, and drains under its budget
    expect(q.pending()).toBe(mine.length)
    let f = 0
    while (q.pending() > 0 && f++ < 200) d.update!(1 / 60)
    expect(q.pending()).toBe(0)
    d.dispose?.()
  })
})
