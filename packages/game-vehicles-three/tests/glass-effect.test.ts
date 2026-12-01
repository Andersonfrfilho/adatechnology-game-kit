import { describe, expect, it } from 'vitest'
import type { VehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '@adatechnology/game-vehicles-fleet'
import { cabinIdsOf, glassEffectsOf, isGlassEvent, paneIdsOf } from '../src/test-area/glass-effect'
import type { DescribedPart } from '../src/test-area/glass-effect'
import type { VehicleEffectEvent } from '../src/test-area/bodywork-effect'
import { defaultEffectIds } from '../src/test-area/types'
import { build } from './vehicle-colliders-support'

/** A 9 mm round (about 500 J) at the middle of a part, along a direction of the world. */
const ROUND = { energy: 500, caliber: 9 }
/** A pane with more hit points than this is laminated (a windshield, armoured glass): it cracks or is pierced and stays in its frame. */
const LAMINATED_HP = 1000

type Part = DescribedPart & { readonly hp: number; readonly position: readonly [number, number, number] }

function shoot(vehicle: VehicleDestructible, part: Part): VehicleEffectEvent[] {
  const at = vehicle.partWorldCenter(part.id)
  // towards the middle of the vehicle, a little down: from outside the pane, whichever side it is on
  const middle = vehicle.partWorldCenter(vehicle.describe().parts[0]!.id)
  const direction: [number, number, number] = [middle[0] - at[0], -0.3, middle[2] - at[2]]
  const length = Math.hypot(...direction) || 1
  return vehicle.hit({ type: 'ballistic', part: part.id, point: at, direction: direction.map((v) => v / length), ...ROUND } as never) as unknown as VehicleEffectEvent[]
}

describe('the glass of a vehicle asks for an effect by its kind', () => {
  it('asks for effects of a car, not for the pane of a shopfront', () => {
    // `glass_burst` is 75 shards of 5 to 18 cm of annealed glass: a windshield is laminated and the other windows are tempered
    expect(defaultEffectIds.glass).toBe('vehicle_glass_shatter')
    expect(defaultEffectIds.glassChip).toBe('vehicle_glass_chip')
  })

  // every pane of every vehicle of the fleet, the armoured ones among them: no model is named, a new one is checked the day it enters the fleet
  it.each(fleetVehicleIds)('%s: a laminated pane asks for the chip, a tempered one for the shatter, each once', (key) => {
    const { vehicle, dispose } = build(key)
    const parts = vehicle.describe().parts as unknown as Part[]
    const panes = paneIdsOf(parts)
    for (const id of panes) {
      const part = parts.find((p) => p.id === id)!
      const events = shoot(vehicle, part).filter((e) => e.part === id)
      const asked = glassEffectsOf(events, defaultEffectIds, panes).map((request) => request.effect)
      const shattered = events.some((e) => e.type === 'fracture')
      const marked = events.some((e) => e.type === 'hole' || e.type === 'crack')
      if (part.hp > LAMINATED_HP) {
        expect(shattered, `${key}/${id}: laminated glass stays in its frame`).toBe(false)
        expect(asked, `${key}/${id}`).toEqual(marked ? [defaultEffectIds.glassChip] : [])
      } else {
        expect(shattered, `${key}/${id}: tempered glass lets go whole`).toBe(true)
        expect(asked, `${key}/${id}`).toEqual([defaultEffectIds.glass])
      }
      // the module leaves every event of a pane to the glass effect: none is also played as sparks off sheet
      for (const e of events) if (e.type === 'hole' || e.type === 'crack' || e.type === 'fracture') expect(isGlassEvent(e, panes)).toBe(true)
    }
    dispose()
  })

  it('reads what a part is from the model, never from its name', () => {
    const parts: DescribedPart[] = [
      { id: 'windshield', material: 'glass', tags: ['glass', 'front', 'glass'] },
      { id: 'pane_side', material: 'glass', tags: ['glass'] },
      // a part named like glass that is not a pane, and a lamp whose lens is glass
      { id: 'windshield_wiper', material: 'steel', tags: ['other'] },
      { id: 'window_switch', material: 'plastic', tags: ['other'] },
      { id: 'headlight_left', material: 'glass', tags: ['light', 'lens_glass', 'light'] },
      { id: 'seats', material: 'fabric', tags: ['cabin', 'seat'] },
    ]
    expect([...paneIdsOf(parts)]).toEqual(['windshield', 'pane_side'])
    expect([...cabinIdsOf(parts)]).toEqual(['seats'])
    const events: VehicleEffectEvent[] = [
      { type: 'hole', part: 'windshield_wiper', worldPoint: [0, 1, 0] },
      { type: 'hole', part: 'window_switch', worldPoint: [0, 1, 0] },
      { type: 'hole', part: 'headlight_left', worldPoint: [0, 1, 0] },
    ]
    expect(glassEffectsOf(events, defaultEffectIds, paneIdsOf(parts))).toEqual([])
    expect(events.some((e) => isGlassEvent(e, paneIdsOf(parts)))).toBe(false)
  })

  it('leaves what is not glass alone, and answers each pane of a hit once', () => {
    const panes = new Set(['windshield', 'rear_window'])
    const events: VehicleEffectEvent[] = [
      { type: 'hole', part: 'door_front_left', worldPoint: [0, 1, 0] },
      { type: 'hole', part: 'windshield', worldPoint: [0, 1, 1], worldNormal: [0, 0, 1] },
      { type: 'crack', part: 'windshield', worldPoint: [0, 1, 1] },
      { type: 'hole', part: 'rear_window', worldPoint: [0, 1, -1] },
      { type: 'fracture', part: 'rear_window', point: [0, 1.1, -1] },
    ]
    expect(glassEffectsOf(events, defaultEffectIds, panes)).toEqual([
      { effect: defaultEffectIds.glassChip, point: [0, 1, 1], normal: [0, 0, 1] },
      { effect: defaultEffectIds.glass, point: [0, 1.1, -1] },
    ])
  })
})
