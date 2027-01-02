import { writeFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import { afterAll, describe, expect, it } from 'vitest'

import { crossingTable, measureInterpenetration, unknownCrossings } from './helpers/interpenetration'
import type { Body, Crossing } from './helpers/interpenetration'
import { LEG_PAIRS, ROW_BODIES, SEQUENCES, boneLegScene, skinScene } from './helpers/mannequin-volumes'

/**
 * The legs never pass through each other and the body never goes under the floor (spec 027, owner reports of 2026-12-14: "pernas atravessam uma à outra", "pés atravessando o
 * chão"), on every body of the row, in every demo sequence and the sweep of every joint, sampled at `RATE` per second, through the interpenetration harness.
 * - Bones (level a): the thighs and shanks as the measures' section stacks; two limbs may press into each other by the light-touch share of their soft tissue (`limbContactPressOf`).
 * - Skin (level b): the drawn thighs, shanks and feet against each other's rings, same press; none may cross.
 * - Floor: no skin or joint vertex under y = 0 (`poseSkeleton` stands the body on its sole, the same rings the foot and toes are drawn with).
 * `LEGS_TABLE=<file>` writes the tables instead of asserting.
 */
const RATE = 10
const TABLE = process.env.LEGS_TABLE
const LIMB = (id: string): pure.LimbId => (id.startsWith('thigh') ? 'thigh' : 'shank')
const press = (body: Body, pair: readonly [string, string]): number => pure.limbContactPressOf(body.skeleton.measures, LIMB(pair[0]), LIMB(pair[1]))
/** Float noise of the drawing's matrices: a vertex lies on its ring, and the ring's lowest point is what `poseSkeleton` puts on the floor. */
const FLOOR_TOLERANCE = 1e-6

/**
 * Skin crossings accepted today, by `sequence body pair`, with the reason: none. Until 2026-12-15 the crotch had 20 (legs and sweep_all on the 9 bodies, hip_turn on full_f and full_m,
 * up to 56.7 mm): the pelvis held a thigh's inner side near the midline and the fixed midplane flattened it there. The rigid thigh, the shared groin and the posed contact (groin.ts) took
 * them to 0. A new one fails.
 */
const KNOWN_SKIN: Readonly<Record<string, string>> = {}
/** Under the floor and accepted today, by `sequence body pair`, with the reason. */
const KNOWN_FLOOR: Readonly<Record<string, string>> = {
  'touch_toes child skin x floor': 'the fingertips: the fold is fixed in degrees (solved on the adult, fingertips 6 cm from the toes) and the child reaches 36 mm through the floor; the sole stands on it. Needs the reach solved per body (IK), not a floor rule',
}

describe('legs through legs and the body through the floor', () => {
  describe('bones: no leg section in the other leg in any sequence', () => {
    const all: Crossing[] = []
    afterAll(() => {
      if (TABLE) writeFileSync(`${TABLE}.bone.md`, crossingTable(all, 'a'))
    })

    it.each(ROW_BODIES.map((body) => [body.id, body] as const))('%s', (_id, rowBody) => {
      const rows = measureInterpenetration({ bodies: [rowBody], sequences: SEQUENCES, rate: RATE, scene: boneLegScene, pairs: LEG_PAIRS, tolerance: press })
      all.push(...rows)
      if (!TABLE) expect(unknownCrossings(rows, {})).toEqual([])
    }, 600_000)
  })

  // one test per body (every body in one test held the worker for minutes on CI, past the 60 s vitest gives its own RPC); the table, when asked, gathers them all
  describe('skin: the drawn legs cross nowhere outside the known set, and nothing is under the floor', () => {
    const all: Crossing[] = []
    afterAll(() => {
      if (TABLE) writeFileSync(`${TABLE}.skin.md`, crossingTable(all, 'b'))
    })

    it.each(ROW_BODIES.map((body) => [body.id, body] as const))('%s', (_id, rowBody) => {
      const rows = measureInterpenetration({
        bodies: [rowBody],
        sequences: SEQUENCES,
        rate: RATE,
        scene: skinScene,
        pairs: [...LEG_PAIRS, ['footL', 'footR'], ['shankL', 'footR'], ['footL', 'shankR'], ['skin', 'floor']],
        tolerance: (body, pair) => (pair[1] === 'floor' ? FLOOR_TOLERANCE : press(body, [pair[0].startsWith('foot') ? 'shank' : pair[0], pair[1].startsWith('foot') ? 'shank' : pair[1]])),
      })
      all.push(...rows)
      if (TABLE) return
      expect(unknownCrossings(rows.filter((row) => !row.pair.endsWith('floor')), KNOWN_SKIN)).toEqual([])
      expect(unknownCrossings(rows.filter((row) => row.pair.endsWith('floor')), KNOWN_FLOOR)).toEqual([])
    }, 1_800_000)
  })
})
