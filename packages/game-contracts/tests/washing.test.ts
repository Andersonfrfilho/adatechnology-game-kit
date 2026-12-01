import { describe, expect, it } from 'vitest'

import { BODY_FOAM_SURFACES, BODY_WASH_TARGETS, WASH_SURFACES, bodyFoamOf, isBodyWashTarget, surfacesOfWashTarget } from '../src'

describe('the vocabulary of washing the body', () => {
  it('washes the whole body as the forearms and the chest and belly, every other target as its own place', () => {
    expect(surfacesOfWashTarget('body')).toEqual(['arms', 'torso'])
    for (const target of ['hands', 'hair', 'mouth'] as const) expect(surfacesOfWashTarget(target)).toEqual([target])
  })

  it('reaches every place the body draws foam on, and names only places a hand use knows', () => {
    const reached = new Set(BODY_WASH_TARGETS.flatMap((target) => surfacesOfWashTarget(target)))
    expect([...reached].sort()).toEqual([...BODY_FOAM_SURFACES].sort())
    for (const surface of BODY_FOAM_SURFACES) expect(WASH_SURFACES).toContain(surface)
  })

  it('draws the foam of soaping the body on the forearms and the torso, and keeps the most foam where two targets meet', () => {
    const foam: Record<string, number> = { body: 0.8, hands: 0.3, hair: 0, mouth: 0.5 }
    expect(bodyFoamOf((target) => foam[target] ?? 0)).toEqual({ hands: 0.3, arms: 0.8, torso: 0.8, hair: 0, mouth: 0.5 })
  })

  it('tells a part of the body from an item it washes', () => {
    expect(isBodyWashTarget('body')).toBe(true)
    expect(isBodyWashTarget('torso')).toBe(false)
    expect(isBodyWashTarget('plate_3')).toBe(false)
  })
})
