import { engine } from '@adatechnology/game-floorplan'
import type { FloorplanResult } from '@adatechnology/game-floorplan'
import { register as registerCommercial } from '@adatechnology/game-floorplan-commercial'
import { register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerResidential } from '@adatechnology/game-floorplan-residential'
import { register as registerRural } from '@adatechnology/game-floorplan-rural'
import { describe, expect, it } from 'vitest'

import { UnknownGroundSurfaceError } from '../src'
import { groundLayoutOfPlans } from '../src/lot/ground-layout'
import type { HousePlan } from '../src'

registerResidential(engine, { region: 'br' })
registerCommercial(engine, { region: 'br' })
registerRural(engine)
registerPostApocalyptic(engine)

/** What each ground a plan declares is laid as: a new ground is added here and in `lot/ground-layout`. */
const SURFACES: Readonly<Record<string, string>> = { lawn: 'lawn', dirt: 'dirt', concrete: 'concrete_slab', tile_floor: 'tile_floor', deck_floor: 'wood_floor' }

const STYLES = Object.keys(engine.styles)
const TEMPLATES = (engine.listTemplates() as unknown as readonly { id: string; floorRange: readonly [number, number] | null }[])

type Rect = readonly [number, number, number, number]
interface Declared {
  readonly ground: string
  readonly rect: Rect
}

function declaredGrounds(plan: FloorplanResult): Declared[] {
  const zones = (plan.lot?.zones ?? []).flatMap((zone) => zone.parts.map((rect) => ({ ground: zone.ground as string, rect: rect as Rect })))
  const covers = plan.items.filter((item) => item.category === 'ground_cover').map((item) => ({ ground: item.type, rect: (item as unknown as { aabb: Rect }).aabb }))
  return [...zones, ...covers]
}

describe('the ground the host lays under a lot is the one the plan declares', () => {
  it.each(TEMPLATES.map((template) => template.id))('%s, every style', (id) => {
    const tall = (TEMPLATES.find((template) => template.id === id)?.floorRange?.[0] ?? 1) >= 10
    const wrong = new Set<string>()
    for (const style of STYLES) for (const seed of tall ? [1] : [1, 2, 3]) {
      const plan = engine.generate(id, { seed, style }) as FloorplanResult
      const zones = groundLayoutOfPlans([{ plan: plan as unknown as HousePlan }]).zones ?? []
      for (const { ground, rect } of declaredGrounds(plan)) {
        const laid = zones.some((zone) => zone.surface === SURFACES[ground] && zone.rect?.every((value, i) => value === rect[i]))
        if (!laid) wrong.add(ground)
      }
    }
    expect([...wrong]).toEqual([])
  })

  it.each([
    ['a zone', { lot: { zones: [{ id: 'z', type: 'backyard', ground: 'moon_dust', rect: [0, 0, 1, 1] }] } }],
    ['a ground cover', { items: [{ type: 'moon_dust', category: 'ground_cover', aabb: [0, 0, 1, 1] }] }],
  ])('an unknown ground of %s stops the build instead of being laid as grass', (_name, plan) => {
    expect(() => groundLayoutOfPlans([{ plan: plan as unknown as HousePlan }])).toThrow(UnknownGroundSurfaceError)
  })
})
