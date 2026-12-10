// The slide's chute runs down and out on the side away from its ladder (docs/checklist-ajustes.md §8.7 and §10.17): the child climbs the ladder at the back,
// sits on the platform and slides down the front. Built inward, the chute left the platform on the ladder's side and ran down under the platform, between
// its legs. `B.slide` is the one assembly of the slide (the furniture room by `furnitureSpec`, the house lot by `buildItem`), so this measures it at the
// sizes those paths give it: the props catalogue's and the house plans' (game-floorplan-residential).
import { describe, expect, it } from 'vitest'
import { create, createRecorder, TYPE_DEFS, type Primitive } from '../src'
import { itemFor, stubDocument } from './helpers'

const props = create(undefined, { document: stubDocument() })
const SLIDE = TYPE_DEFS.find((type) => type.id === 'slide')!
/** The sizes the slide is built at: the props catalogue's, and the house plans' (`slide` of the residential catalogue, w 1, d 2.2, h 1.3). */
const SIZES = [
  { name: 'props catalogue', w: SLIDE.w, d: SLIDE.d, h: SLIDE.h },
  { name: 'house plans', w: 1, d: 2.2, h: 1.3 },
]

type Box = Extract<Primitive, { kind: 'box' }>
type V3 = [number, number, number]

/** The corners of a box primitive (rotation order YXZ, as the api draws it). */
const cornersOf = (p: Box): V3[] => {
  const out: V3[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    let [a, b, c] = [(sx * p.w) / 2, (sy * p.h) / 2, (sz * p.d) / 2]
    ;[a, b] = [a * Math.cos(p.rz) - b * Math.sin(p.rz), a * Math.sin(p.rz) + b * Math.cos(p.rz)]
    ;[b, c] = [b * Math.cos(p.rx) - c * Math.sin(p.rx), b * Math.sin(p.rx) + c * Math.cos(p.rx)]
    ;[a, c] = [a * Math.cos(p.ry) + c * Math.sin(p.ry), -a * Math.sin(p.ry) + c * Math.cos(p.ry)]
    out.push([p.x + a, p.y + p.h / 2 + b, p.z + c])
  }
  return out
}

/** The platform (the deck the child sits on), the ladder (its rungs) and the chute (the long boards tilted down) of the slide, in its own frame. */
const partsOf = (size: (typeof SIZES)[number]) => {
  const { api, primitives } = createRecorder()
  props.builders.slide(itemFor(size.w, size.d, size.h), api)
  const boxes = primitives.filter((p): p is Box => p.kind === 'box')
  const deck = boxes.find((p) => Math.abs(p.w - 0.74) < 1e-6 && Math.abs(p.d - 0.74) < 1e-6 && p.h < 0.1)!
  const rungs = boxes.filter((p) => Math.abs(p.w - 0.56) < 1e-6 && p.h < 0.05 && p.d < 0.05)
  const chute = boxes.filter((p) => Math.abs(p.rx) > 0.2 && p.d > 1).flatMap(cornersOf)
  return { deck, rungs, chute }
}

describe.each(SIZES)('the slide at the size of the $name', (size) => {
  it('has a deck, a ladder and a chute', () => {
    const { deck, rungs, chute } = partsOf(size)
    expect(deck).toBeDefined()
    expect(rungs.length).toBeGreaterThanOrEqual(4)
    expect(chute.length).toBeGreaterThan(0)
  })

  it('the ladder stands behind the deck and the chute ends out in front of it, low, on the other side', () => {
    const { deck, rungs, chute } = partsOf(size)
    const deckFront = deck.z + deck.d / 2
    const deckBack = deck.z - deck.d / 2
    const ladder = rungs.reduce((sum, rung) => sum + rung.z, 0) / rungs.length
    const low = Math.min(...chute.map((corner) => corner[1]))
    // where the chute ends: the middle of its lowest corners
    const mouth = chute.filter((corner) => corner[1] < low + 0.1)
    const mouthZ = mouth.reduce((sum, corner) => sum + corner[2], 0) / mouth.length
    const top = chute.filter((corner) => corner[1] > Math.max(...chute.map((c) => c[1])) - 0.1)
    const topZ = top.reduce((sum, corner) => sum + corner[2], 0) / top.length
    console.log(`SLIDE ${size.name}: deck z ${deckBack.toFixed(2)}..${deckFront.toFixed(2)}, ladder z ${ladder.toFixed(2)}, chute from z ${topZ.toFixed(2)} down to z ${mouthZ.toFixed(2)} at ${low.toFixed(2)} m`)
    expect(ladder, 'the ladder is not behind the deck').toBeLessThan(deckBack)
    expect(mouthZ, 'the chute does not end out in front of the deck').toBeGreaterThan(deckFront + 0.3)
    expect(topZ, 'the chute does not start at the front of the deck').toBeGreaterThan(deck.z)
    expect(low, 'the chute does not come down near the ground').toBeLessThan(0.4)
    expect(Math.sign(mouthZ - deck.z), 'the chute ends on the ladder side').toBe(-Math.sign(ladder - deck.z))
  })
})
