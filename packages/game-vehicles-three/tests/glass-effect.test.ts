import { describe, expect, it } from 'vitest'
import type { VehicleDestructible } from '@adatechnology/game-vehicles'
import { glassEffectsOf } from '../src/test-area/glass-effect'
import type { VehicleEffectEvent } from '../src/test-area/bodywork-effect'
import { defaultEffectIds } from '../src/test-area/types'
import { build } from './vehicle-colliders-support'

/** A 9 mm round (about 500 J) at the middle of a part, along a direction of the world. */
function shoot(vehicle: VehicleDestructible, part: string, direction: [number, number, number]): VehicleEffectEvent[] {
  return vehicle.hit({ type: 'ballistic', point: vehicle.partWorldCenter(part), direction, energy: 500, caliber: 9 } as never) as unknown as VehicleEffectEvent[]
}

describe('the glass of a car asks for an effect by its kind', () => {
  it('asks for effects of a car, not for the pane of a shopfront', () => {
    // `glass_burst` is 75 shards of 5 to 18 cm of annealed glass: a windshield is laminated and the other windows are tempered
    expect(defaultEffectIds.glass).toBe('vehicle_glass_shatter')
    expect(defaultEffectIds.glassChip).toBe('vehicle_glass_chip')
  })

  it('a round into the windshield (laminated: it cracks and stays) asks for the chip at the hit, once, and never for the pane letting go', () => {
    const { vehicle, dispose } = build('midsize_sedan')
    const events = shoot(vehicle, 'windshield', [0, -0.3, -1])
    expect(events.some((e) => e.part === 'windshield' && (e.type === 'hole' || e.type === 'crack'))).toBe(true)
    expect(events.some((e) => e.part === 'windshield' && e.type === 'fracture')).toBe(false)
    const asked = glassEffectsOf(events, defaultEffectIds).filter((request) => request.effect !== undefined)
    expect(asked.map((request) => request.effect)).toEqual([defaultEffectIds.glassChip])
    dispose()
  })

  it('a round into a side window (tempered: the whole pane lets go) asks for the shatter once, not once for the hole and once more for the pane', () => {
    const { vehicle, dispose } = build('midsize_sedan')
    const events = shoot(vehicle, 'window_front_left', [1, 0, 0])
    const ofPane = events.filter((e) => e.part === 'window_front_left')
    expect(ofPane.some((e) => e.type === 'fracture')).toBe(true)
    expect(glassEffectsOf(ofPane, defaultEffectIds).map((request) => request.effect)).toEqual([defaultEffectIds.glass])
    dispose()
  })

  it('leaves what is not glass alone, and answers each pane of a hit once', () => {
    const events: VehicleEffectEvent[] = [
      { type: 'hole', part: 'door_front_left', worldPoint: [0, 1, 0] },
      { type: 'hole', part: 'windshield', worldPoint: [0, 1, 1], worldNormal: [0, 0, 1] },
      { type: 'crack', part: 'windshield', worldPoint: [0, 1, 1] },
      { type: 'hole', part: 'rear_window', worldPoint: [0, 1, -1] },
      { type: 'fracture', part: 'rear_window', point: [0, 1.1, -1] },
    ]
    expect(glassEffectsOf(events, defaultEffectIds)).toEqual([
      { effect: defaultEffectIds.glassChip, point: [0, 1, 1], normal: [0, 0, 1] },
      { effect: defaultEffectIds.glass, point: [0, 1.1, -1] },
    ])
  })
})
