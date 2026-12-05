import { describe, expect, it } from 'vitest'

import type { PartBox } from '../src/internal'
import { roundPartsRadius } from '../src/round-parts'

const disc = (radius: number, at: [number, number, number] = [0, 0.5, 0]): PartBox => ({ center: at, half: [radius, 0.02, radius], round: true })
const flat = (reachX: number, reachZ: number, at: [number, number, number] = [0, 0.52, 0]): PartBox => ({ center: at, half: [reachX, 0.003, reachZ] })

/**
 * Which pieces the engine gives rolling resistance (`rollingOf`) and stands on their width (`topple`): the ones that are a wheel. A round tabletop with a plank on it, inside its
 * rim, is one: without its resistance such a table kept turning on its rim for good (property-break, case 188). A part that reaches past the rim makes it no wheel.
 */
describe('a piece rolls on its round parts when nothing else of it reaches past their rim', () => {
  it('a body of cylinders only rolls on the widest', () => {
    expect(roundPartsRadius([disc(0.9), { center: [0, -0.1, 0], half: [0.05, 0.5, 0.05], round: true }])).toBeCloseTo(0.9)
  })

  it.each([0.1, 0.5, 0.95])('a flat part whose far corner is inside the rim of a disc of %d m does not stop it', (radius) => {
    const reach = radius * 0.6
    expect(roundPartsRadius([disc(radius), flat(reach, reach * 0.4)])).toBeCloseTo(radius)
  })

  it('the rim is measured from the disc, not from the piece: a flat part off to one side is past it', () => {
    expect(roundPartsRadius([disc(0.5), flat(0.1, 0.1, [0.55, 0.52, 0])])).toBeUndefined()
  })

  it.each([0.1, 0.5, 0.95])('a flat part that reaches past the rim of a disc of %d m makes it no wheel', (radius) => {
    expect(roundPartsRadius([disc(radius), flat(radius * 1.3, radius * 0.2)])).toBeUndefined()
  })

  it('a body with no round part, or with a hull, rolls on nothing', () => {
    expect(roundPartsRadius([flat(0.3, 0.3)])).toBeUndefined()
    expect(roundPartsRadius([disc(0.3), { center: [0, 0, 0], half: [0.1, 0.1, 0.1], hull: [0, 0, 0] }])).toBeUndefined()
    expect(roundPartsRadius(undefined)).toBeUndefined()
  })
})
