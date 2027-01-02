import { describe, expect, it } from 'vitest'

import { openCloseFight as open } from './support/close-fight'

/**
 * Blows from too near (owner, 2026-12-22: "se eu chego muito perto o soco atravessa, em vez de ser golpes curtos"; the same day, in third person: the arm goes through the body). Every frame of each blow
 * the player's whole arm (upper arm, forearm, palm, fingers and thumb, with their skin) is measured against the head and the trunk of the body in front, and against its own other arm, from the drawn
 * joints; at the contact and just after it, the vertices of the drawn skin too. Both views, and an aim on the face and one on the shoulder.
 */
/** How deep the arm may be, metres: at the contact; in any frame (an arm folds in a frame or two, it does not leap); and for longer than `BRIEF` frames in a row. */
const AT_CONTACT = 0.03
const EVER = 0.06
const LASTING = 0.035
const BRIEF = 3
/** The body's own two arms in each other, metres (the giving arm is a frame behind the striking one in a chain). */
const OWN = 0.01
/** The deepest vertex of the drawn skin of the arm at the contact and just after it, metres (the skin bulges past the capsules of the joints by about a centimetre). */
const SKIN = 0.04

const BLOWS = ['jab', 'punch_right', 'hook', 'uppercut'] as const

const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`

describe('a blow from too near is short and stops on the skin', () => {
  it.each([
    ['third', 'elder_m', 'face', 1.55, 0],
    ['first', 'elder_m', 'face', 1.55, 0],
    ['third', 'elder_m', 'shoulder', 1.35, 0.18],
    ['third', 'tall_m', 'face', 1.6, 0],
    ['first', 'average_f', 'face', 1.45, 0],
  ] as const)(
    '%s person, %s, aimed at the %s: no arm in the body or in the other arm',
    async (view, id, _where, height, side) => {
      const { room, play, frames, standAt, deepest, ownDepth, skinDepth, avatar } = await open()
      room.setCameraMode(view)
      play.cast(id, 'untrained', 'block')
      const failures: string[] = []
      const rows: string[] = []
      for (const at of [0.5, 0.7]) {
        for (const chain of [...BLOWS.map((blow) => [blow]), BLOWS]) {
          play.fightVitals(id)?.reset()
          for (let k = 0; k < 14; k++) {
            standAt(id, at, height, side)
            frames(10)
          }
          await new Promise((resolve) => setImmediate(resolve)) // three minutes of blows on the CI must not starve the test runner
          const label = `${at} m ${chain.join('+')}`
          let [contact, ever, own, skin, lasting, run] = [0, 0, 0, 0, 0, 0]
          let sinceContact = Infinity
          const { contacts } = play.fight
          let next = 0
          play.act(chain[next++]!)
          for (let k = 0; k < 110; k++) {
            const seen = play.fight.contacts
            play.fightVitals(id)?.reset()
            play.fightVitals('player')?.reset()
            const hand = avatar().fight.fistOf(chain[next - 1]!)!.hand
            frames(1)
            const depth = deepest(id)
            sinceContact = play.fight.contacts > seen ? 0 : sinceContact + 1
            if (sinceContact === 0) contact = Math.max(contact, depth)
            if (sinceContact === 0 || sinceContact === 3) skin = Math.max(skin, skinDepth(id, hand))
            if (sinceContact === 0 && next < chain.length) play.act(chain[next++]!)
            ever = Math.max(ever, depth)
            run = depth > LASTING ? run + 1 : 0
            lasting = Math.max(lasting, run)
            own = Math.max(own, ownDepth())
          }
          rows.push(`${view} ${id} ${label}: contact ${cm(contact)}, ever ${cm(ever)}, over ${cm(LASTING)} for ${lasting} frames, own arms ${cm(own)}, drawn skin ${cm(skin)}`)
          if (play.fight.contacts - contacts !== chain.length) failures.push(`${label}: ${play.fight.contacts - contacts} contacts of ${chain.length}`)
          if (contact > AT_CONTACT || ever > EVER || lasting > BRIEF || own > OWN || skin > SKIN) failures.push(rows.at(-1)!)
        }
      }
      if (process.env.CLOSE_TABLE) console.log(rows.join('\n'))
      expect(failures).toEqual([])
    },
    900_000,
  )
})
