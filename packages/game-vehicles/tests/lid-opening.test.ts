import { describe, expect, it } from 'vitest'
import { DROP_GATE_OPEN, TAILGATE_OPEN, TRUNK_LID_OPEN, lidKindOf, lidOpenAngle, lidOpeningOf, polygonSdf } from '../src/destructible/lid-opening'
import type { LidOpeningInput, LidSeamPoint, SkinProbe } from '../src/destructible/lid-opening'
import { convexHull } from '../src/destructible/lid-measure'

/**
 * A three-box body, 1.8 m wide, its tail at x = -2.4: a deck at 1.0 m from the tail to x = -1.8, a rear window leaning from there up to the roof
 * at 1.4 m. The damage zone of its lid is the box the kit derives: it starts 15 cm behind the tail and stands 20 cm over the deck.
 */
const TAIL = -2.4
const DECK = 1.0
const HALF_WIDTH = 0.9
const sedanSkin: SkinProbe = {
  top: (x, z) => (Math.abs(z) > HALF_WIDTH || x < TAIL ? null : x < -1.8 ? DECK : Math.min(1.4, DECK + (x + 1.8))),
  rear: (y, z) => (Math.abs(z) > HALF_WIDTH || y > 1.4 ? null : y <= DECK ? TAIL : -1.8 + (y - DECK)),
  side: (x, y) => (x < TAIL || y > 1.4 ? null : HALF_WIDTH),
}
const ZONE = { x0: TAIL - 0.15, x1: -1.7, y0: 0.56, y1: DECK + 0.2, z0: -0.78, z1: 0.78 }
/** The seam a sedan draws: up the rear face between the lamps and round the deck. */
const SEDAN_SEAM: LidSeamPoint[] = [
  { y: 0.95, z: -0.4 },
  { y: 0.62, z: -0.4 },
  { y: 0.62, z: 0.4 },
  { y: 0.95, z: 0.4 },
  { top: true, x: -2.3, z: 0.6 },
  { top: true, x: -1.85, z: 0.6 },
  { top: true, x: -1.85, z: -0.6 },
  { top: true, x: -2.3, z: -0.6 },
]
const sedan: LidOpeningInput = { box: ZONE, seam: SEDAN_SEAM, rearGlass: { x0: -1.8, x1: -1.4, y0: 1.0, y1: 1.4, z0: -0.6, z1: 0.6 }, clearance: 0.2, skin: sedanSkin }

/** A two-box body: the rear face leans from the tail at the sill to the roof, and the rear window stands on it. */
const hatchSkin: SkinProbe = {
  top: (x, z) => (Math.abs(z) > HALF_WIDTH || x < TAIL ? null : Math.min(1.4, 1.0 + (x - TAIL) * 2)),
  rear: (y, z) => (Math.abs(z) > HALF_WIDTH || y > 1.4 ? null : y <= 1.0 ? TAIL : TAIL + (y - 1.0) / 2),
  side: (x, y) => (x < TAIL || y > 1.4 ? null : HALF_WIDTH),
}
const HATCH_GLASS = { x0: -2.38, x1: -2.2, y0: 1.02, y1: 1.38, z0: -0.6, z1: 0.6 }
const hatch: LidOpeningInput = { box: { ...ZONE, x1: TAIL + 0.5 }, seam: SEDAN_SEAM.filter((p) => !p.top), rearGlass: HATCH_GLASS, clearance: 0.2, skin: hatchSkin }

describe('how the rear leaf of a vehicle opens', () => {
  it('a seam drawn over the deck is a trunk lid: cut by the seam, hinged on the deck', () => {
    const o = lidOpeningOf(sedan)
    expect(o.kind).toBe('trunk')
    expect(o.takesRearGlass).toBe(false)
    // the hinge is on the body, at the front edge of the seam: not on the top corner of the damage zone, which is in the air over the deck
    expect(o.hinge.x).toBeCloseTo(-1.85, 5)
    expect(o.hinge.y).toBeCloseTo(DECK, 5)
    expect(o.openAngle).toBeCloseTo(-TRUNK_LID_OPEN, 5)
    // inside the seam on the deck and on the rear face; the fenders beside it and the deck in front of it stay on the body
    expect(o.region.sdf(-2.0, DECK, 0)).toBeLessThan(0)
    expect(o.region.sdf(TAIL, 0.8, 0)).toBeLessThan(0)
    expect(o.region.sdf(-2.0, DECK, 0.7)).toBeGreaterThan(0)
    expect(o.region.sdf(TAIL, 0.8, 0.6)).toBeGreaterThan(0)
    expect(o.region.sdf(-1.75, DECK, 0)).toBeGreaterThan(0)
  })

  it('the luggage space stays inside the body: behind the tail skin, under the deck, between the sides', () => {
    const bay = lidOpeningOf(sedan).bay!
    expect(bay).not.toBeNull()
    // the damage zone starts 15 cm behind the tail and stands 20 cm over the deck: a tub of its size pokes out of the car
    expect(bay.x0).toBeGreaterThan(TAIL)
    expect(bay.top).toBeLessThan(DECK)
    expect(bay.halfWidth).toBeLessThan(HALF_WIDTH)
    expect(bay.x1).toBeLessThan(-1.85)
    expect(bay.floor).toBeGreaterThanOrEqual(ZONE.y0)
  })

  it('the tub stays between the rear wheels where it passes them', () => {
    const bay = lidOpeningOf({ ...sedan, wheels: [[-2.0, 0.5, 0.32]] }).bay!
    expect(bay.halfWidth).toBeLessThan(0.5)
  })

  it('a rear window that comes down to the tail stands on a tailgate: it goes with the leaf, hinged on the roof', () => {
    const o = lidOpeningOf(hatch)
    expect(o.kind).toBe('tailgate')
    expect(o.takesRearGlass).toBe(true)
    expect(o.hinge).toEqual({ x: HATCH_GLASS.x1, y: HATCH_GLASS.y1 })
    expect(o.openAngle).toBeCloseTo(-TAILGATE_OPEN, 5)
    // the panel between the seam's uprights and the window over it; the corner of the body beside the panel stays
    expect(o.region.sdf(TAIL, 0.8, 0)).toBeLessThan(0)
    expect(o.region.sdf(-2.3, 1.2, 0)).toBeLessThan(0)
    expect(o.region.sdf(TAIL, 0.8, 0.7)).toBeGreaterThan(0)
    // every face in it is the leaf: a tailgate wraps round the corners of the tail
    expect(o.region.outward).toBeNull()
  })

  it('a tailgate follows the outline of its window: the pillars beside a pane that narrows stay on the body', () => {
    const outline: Array<[number, number]> = [
      [1.02, -0.6],
      [1.38, -0.4],
      [1.38, 0.4],
      [1.02, 0.6],
    ]
    const o = lidOpeningOf({ ...hatch, rearGlassOutline: outline })
    expect(o.region.sdf(-2.25, 1.36, 0)).toBeLessThan(0)
    expect(o.region.sdf(-2.25, 1.36, 0.58)).toBeGreaterThan(0)
    expect(lidOpeningOf(hatch).region.sdf(-2.25, 1.36, 0.58)).toBeLessThan(0)
  })

  it('a zone hinged down is the gate of a bed: the rear wall alone, hinged at the floor, dropping backwards until level', () => {
    const bed = { x0: -2.25, x1: -1.0, y: 0.8 }
    const o = lidOpeningOf({ box: { x0: TAIL - 0.1, x1: -0.9, y0: 0.4, y1: 1.3, z0: -0.8, z1: 0.8 }, hinge: 'down', bed, clearance: 0.25, skin: sedanSkin })
    expect(o.kind).toBe('drop_gate')
    expect(o.openAngle).toBeCloseTo(DROP_GATE_OPEN, 5)
    expect(o.openAngle).toBeGreaterThan(0)
    expect(o.hinge.y).toBeCloseTo(bed.y, 5)
    expect(o.hinge.x).toBeLessThan(bed.x0)
    // the model draws the bed: no tub is put in it
    expect(o.bay).toBeNull()
    // the wall, not the floor of the bed in front of it nor the body under the floor
    expect(o.region.sdf(TAIL + 0.02, 1.0, 0)).toBeLessThan(0)
    expect(o.region.sdf(-1.6, 0.82, 0)).toBeGreaterThan(0)
    expect(o.region.sdf(TAIL + 0.02, 0.6, 0)).toBeGreaterThan(0)
  })

  it('a model that draws no seam and has no window at the tail keeps the panel of its zone, hinged on the skin', () => {
    const o = lidOpeningOf({ ...sedan, seam: undefined })
    expect(o.kind).toBe('panel')
    // on the skin under the front edge of the zone, not on the zone's top, 20 cm over the deck
    expect(o.hinge.y).toBeCloseTo(sedanSkin.top(o.hinge.x, 0)!, 9)
    expect(o.hinge.y).toBeLessThan(ZONE.y1 - 0.1)
  })

  it('the clips ask the same question and get the same answer', () => {
    for (const input of [sedan, hatch, { ...sedan, hinge: 'down' }, { ...sedan, seam: undefined }]) {
      const o = lidOpeningOf(input)
      expect(lidKindOf(input)).toBe(o.kind)
      expect(lidOpenAngle(o.kind)).toBeCloseTo(o.openAngle, 9)
    }
  })

  it('polygonSdf is negative inside, positive outside and the distance to the nearest edge', () => {
    const square: Array<[number, number]> = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]
    expect(polygonSdf(square, 1, 1)).toBeCloseTo(-1, 9)
    expect(polygonSdf(square, 3, 1)).toBeCloseTo(1, 9)
    expect(polygonSdf(square, 0.25, 1)).toBeCloseTo(-0.25, 9)
  })

  it('convexHull drops the points inside and keeps the corners in order', () => {
    const hull = convexHull([
      [0, 0],
      [1, 1],
      [2, 0],
      [2, 2],
      [0, 2],
      [1, 0.5],
    ])
    expect(hull).toHaveLength(4)
    expect(Math.abs(polygonSdf(hull, 1, 1))).toBeCloseTo(1, 9)
    expect(polygonSdf(hull, 1, 1)).toBeLessThan(0)
  })
})
