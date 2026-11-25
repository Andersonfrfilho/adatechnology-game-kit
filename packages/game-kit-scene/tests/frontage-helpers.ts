import { engine } from '@adatechnology/game-floorplan'
import { commercialTemplateIds, register as registerCommercial } from '@adatechnology/game-floorplan-commercial'
import { register as registerResidential, residentialTemplateIds } from '@adatechnology/game-floorplan-residential'
import { register as registerRural, ruralTemplateIds } from '@adatechnology/game-floorplan-rural'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'

import { planStreet } from '../src/frontage/street-plan'
import type { StreetPlan } from '../src/frontage/street-plan'

let registered = false
export function typologies(): readonly string[] {
  if (!registered) {
    registerResidential(engine, { region: 'br' })
    registerCommercial(engine, { region: 'br' })
    registerStructure(engine)
    registerRural(engine)
    registered = true
  }
  return [...residentialTemplateIds, ...commercialTemplateIds, ...ruralTemplateIds]
}

/** The plan of one typology as the area lays it: in front of the room's +z, the group turned half a circle at `depth / 2`. */
export function streetOf(template: string, seed = 3): StreetPlan | undefined {
  typologies()
  const plan = engine.generate(template, { seed, street: 'network' })
  const depth = Number(plan.d) || 10
  return planStreet({ houses: [{ plan, x: (Number(plan.w) || 10) / 2, z: depth / 2 }], seed })
}
