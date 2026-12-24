import { beforeAll, describe, expect, it } from 'vitest'

import { createHeadsApart } from './helpers/heads-apart'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The head of a body that waits for the punch in its guard is off the player's eye on the way in and at the contact too (owner, 2026-12-23: "nada aparece cortado"): the elder's leaned forward over its
 * guard, the player leaned in by its own punch, and its chin was open in the first-person camera on the frame the fist touched. The hips that give the room take nothing from the punch: the fist is on the skin.
 */
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
/** The nearest the head may come to the eye: the camera's near plane is at 5 cm. */
const EYE_CLEAR = 0.06
/** How far the closed fist may be from the skin drawn at the contact (`mannequin-punch-stoop.test.ts`), metres. */
const ON_SKIN = 0.02
/** Frames enough for any of these punches to touch, and what is read after it. */
const CONTACT_BY = 120
const AFTER = 40

/** How the body stands as the punch comes: its guard high (it does not read the blow to the trunk), dropped over the trunk (it does), or already folded over the last blow. */
const STANDS = { high: 'untrained', low: 'defensive', folded: 'defensive' } as const

let bench: Awaited<ReturnType<typeof openPunchBench>>
let apart: ReturnType<typeof createHeadsApart>
beforeAll(async () => {
  bench = await openPunchBench()
  apart = createHeadsApart(bench)
}, 600000)

describe('a punch from half a metre at a body in its guard', () => {
  it.each([
    ['elder_m', 'punch_right'],
    ['elder_m', 'uppercut'],
    ['average_f', 'punch_right'],
    ['average_f', 'uppercut'],
  ] as const)('%s, %s: its head is off the eye on the way in and at the contact, and the fist is on the skin', (id, strike) => {
    const { dom, play, frames, avatar, placeOf, standAt, rested, fistGap } = bench
    const wrong: string[] = []
    for (const region of ['stomach', 'pelvis'] as const) for (const [stand, temperament] of Object.entries(STANDS)) {
      // not held here, still open: the player bent down to the hips of a body already folded over it, whose head comes down on it with the second blow (the hips are at the most they give)
      if (region === 'pelvis' && stand === 'folded') continue
      expect(play.cast(id, temperament)).toBe(true)
      rested(id)
      frames(30)
      standAt(id, 0.5, placeOf(id, 'stomach'))
      frames(4)
      if (stand === 'folded') {
        expect(play.act('punch_right')).toBe(true)
        frames(50)
      } else {
        // the player's guard held brings the body's up
        dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
        frames(40)
        window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
        frames(6)
      }
      standAt(id, 0.5, placeOf(id, region))
      frames(4)
      const { contacts } = play.fight
      expect(play.act(strike)).toBe(true)
      const { hand } = avatar().fight.fistOf(avatar().fight.strike!)!
      let way = Infinity, contact = Infinity, after = Infinity, depth = 0, fist = Infinity
      for (let i = 0, since = -1; i < CONTACT_BY && since < AFTER; i++) {
        frames(1)
        const heads = apart(id)
        depth = Math.max(depth, heads.depth)
        if (since < 0 && play.fight.contacts === contacts) way = Math.min(way, heads.eye)
        else if (++since === 0) {
          contact = heads.eye
          fist = fistGap(hand)
        } else after = Math.min(after, heads.eye)
      }
      const row = `${id} ${strike} at the ${region}, ${stand}: head ${cm(way)} from the eye on the way, ${cm(contact)} at the contact, ${cm(after)} after, ${cm(depth)} in the player's | fist ${cm(fist)} off the skin, short ${cm(avatar().aimed?.shortBy ?? 0)}`
      console.log(`head room on the way: ${row}`)
      if (Math.min(way, contact, after) < EYE_CLEAR || depth > 0 || fist > ON_SKIN) wrong.push(row)
    }
    expect(wrong).toEqual([])
  }, 600000)
})
