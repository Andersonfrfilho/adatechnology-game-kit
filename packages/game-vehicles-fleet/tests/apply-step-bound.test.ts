import { describe, expect, it } from 'vitest'
import type { Mesh } from 'three'
import { CONSEQUENCE_UNITS_PER_STEP, CONSEQUENCE_WEIGHT, buildVehicleItem } from '@adatechnology/game-vehicles'
import { fleetGroups } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * The dent of a blast's job (`door-tear.ts`) is hung on every mesh it reached in ONE step of the consequence queue (the body is never drawn half dented), whose cost is declared in
 * vertices (`CONSEQUENCE_WEIGHT.dent`). A structural bound, not a clock: over the whole catalogue, the vertices of the body's skin never declare more units than a step holds
 * (a heavier one would be clamped, and cost more than the 4 ms a step is aimed at). The leaf's cut is not in this bound: see progresso-fable.md, fable7.
 */
const keys = Object.values(fleetGroups).flat() as string[]

describe('the apply steps of a blast job stay inside the units of a step', () => {
  it('has the whole catalogue to walk', () => {
    expect(keys.length).toBeGreaterThanOrEqual(69)
  })

  it.each(keys.map((key) => [key]))('%s', (key) => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, key)
    const meshes: Mesh[] = []
    item.root.traverse((o: unknown) => {
      const m = o as Mesh
      if (m.isMesh && m.geometry?.attributes.position) meshes.push(m)
    })
    const deform = new Set<unknown>(item.vehicle.deform ?? [])
    // every mesh of the body's skin at once: the dent's single step
    const dentUnits = meshes.filter((m) => deform.has(m)).reduce((n, m) => n + (m.geometry.attributes.position!.count * CONSEQUENCE_WEIGHT.dent) / 1000, 0)
    expect(dentUnits).toBeLessThanOrEqual(CONSEQUENCE_UNITS_PER_STEP)
  })
})
