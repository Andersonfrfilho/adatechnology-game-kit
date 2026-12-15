import { describe, expect, it } from 'vitest'

/**
 * What the structural review of the concrete pole (engenheiro-estrutural, PR #879 and its sequel) found and is not done yet: the list only shrinks. An item that is
 * fixed leaves the list and the count below goes down with it; a new one goes in only with the owner's word.
 */
const DEBT: ReadonlyArray<{ readonly id: string; readonly owner: string; readonly what: string }> = [
  { id: 'steel-ca50', owner: 'game-destruction', what: 'the bars yield at 250 MPa (steel of `materials.json`); a cast pole is reinforced with CA-50 (500 MPa, NBR 7480)' },
  { id: 'stirrup-spacing', owner: 'game-destruction', what: 'stirrups every 15 cm (`STIRRUP_SPACING`); NBR 6118 18.4.3 asks at most 12 bar diameters, 12 cm for 10 mm bars' },
  { id: 'bars-moment-section', owner: 'game-destruction', what: '`barsMoment` is the plastic moment of the bars alone: no strain compatibility, no concrete left in compression across a partial cut, and the weight on the cut taken when it gave, not again' },
  { id: 'nbr-8451', owner: 'game-urban', what: 'the pole is not sized by NBR 8451 (nominal load at the top, taper, prestress): its section and bars are the catalogue’s' },
  { id: 'top-section', owner: 'game-urban', what: 'the top stretch is 17 cm across, under the smallest top NBR 8451 gives for a distribution pole' },
  { id: 'conduit-stretch', owner: 'game-urban', what: 'the 10 m conduit is drawn as one stretch, not fixed to the pole along its length' },
  { id: 'part-holding-by-height', owner: 'game-urban', what: '`partHolding` hangs what a pole carries on the stretch at its height only, not on what it is fixed to' },
  { id: 'grid-strip', owner: 'game-destruction', what: 'a strip under 1 cm left over by the block grid of a member is dropped (`unitGrid`): its concrete is missing from the section' },
  { id: 'bullet-joint-falloff', owner: 'game-destruction', what: 'a round wears every joint of the part it hits alike (`wearJoints` with no `blow`): a blow falls off with the distance to the joint, a round does not' },
  { id: 'round-member-wear', owner: 'game-destruction', what: 'a round member (a cylinder) takes no local wear (`wearMember` reads boxes only): the street pole is cast as a box turned 45° for it' },
]

describe('the structural debt of the concrete pole', () => {
  it('only shrinks', () => {
    expect(new Set(DEBT.map((item) => item.id)).size).toBe(DEBT.length)
    expect(DEBT.length).toBeLessThanOrEqual(10)
  })
})
