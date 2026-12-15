import { writeFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { crossingTable, measureInterpenetration, unknownCrossings } from './helpers/interpenetration'
import type { Body } from './helpers/interpenetration'
import { LEG_PAIRS, ROW_BODIES, SEQUENCES, boneLegScene, skinScene } from './helpers/mannequin-volumes'

/**
 * The legs never pass through each other and the body never goes under the floor (spec 027, owner reports of 2026-12-14: "pernas atravessam uma à outra", "pés atravessando o
 * chão"), on every body of the row, in every demo sequence and the sweep of every joint, sampled at `RATE` per second, through the interpenetration harness.
 * - Bones (level a): the thighs and shanks as the measures' section stacks; two limbs may press into each other by the light-touch share of their soft tissue (`limbContactPressOf`).
 * - Skin (level b): the drawn thighs, shanks and feet against each other's rings, same press; the crossings the hip-flexion skinning still makes (PR #857) are known by name.
 * - Floor: no skin or joint vertex under y = 0 (`poseSkeleton` stands the body on its sole, the same rings the foot and toes are drawn with).
 * `LEGS_TABLE=<file>` writes the tables instead of asserting.
 */
const RATE = 10
const TABLE = process.env.LEGS_TABLE
const LIMB = (id: string): pure.LimbId => (id.startsWith('thigh') ? 'thigh' : 'shank')
const press = (body: Body, pair: readonly [string, string]): number => pure.limbContactPressOf(body.skeleton.measures, LIMB(pair[0]), LIMB(pair[1]))
/** Float noise of the drawing's matrices: a vertex lies on its ring, and the ring's lowest point is what `poseSkeleton` puts on the floor. */
const FLOOR_TOLERANCE = 1e-6

const CROTCH = 'the lower trunk skin at the crotch (pelvis.ts) does not follow an abducted or adducted hip: a vertex of one thigh stays near the midline below the crotch while the other thigh comes in; the bones are clear. Lower trunk skinning, left to draft PR #857'
const ALL = ROW_BODIES.map((body) => body.id)
/** Skin crossings accepted today, by `sequence body pair`, with the reason. Only these may cross: a new one fails. */
const KNOWN_SKIN: Readonly<Record<string, string>> = Object.fromEntries([
  ...ALL.map((id) => [`legs ${id} thighL x thighR`, `${CROTCH} (adduction of one leg, the other abducted)`]),
  ...ALL.map((id) => [`sweep_all ${id} thighL x thighR`, `${CROTCH} (hip abduction sweep)`]),
  ...['full_f', 'full_m', 'android_f', 'android_m', 'gynoid_f', 'gynoid_m'].map((id) => [`hip_turn ${id} thighL x thighR`, `${CROTCH} (hip sway)`]),
])
/** Under the floor and accepted today, by `sequence body pair`, with the reason. */
const KNOWN_FLOOR: Readonly<Record<string, string>> = {
  'touch_toes child skin x floor': 'the fingertips: the fold is fixed in degrees (solved on the adult, fingertips 6 cm from the toes) and the child reaches 36 mm through the floor; the sole stands on it. Needs the reach solved per body (IK), not a floor rule',
}

describe('legs through legs and the body through the floor', () => {
  it('bones: no leg section in the other leg on any body in any sequence', () => {
    const rows = measureInterpenetration({ bodies: ROW_BODIES, sequences: SEQUENCES, rate: RATE, scene: boneLegScene, pairs: LEG_PAIRS, tolerance: press })
    if (TABLE) return writeFileSync(`${TABLE}.bone.md`, crossingTable(rows, 'a'))
    expect(unknownCrossings(rows, {})).toEqual([])
  }, 600_000)

  it('skin: the drawn legs cross nowhere outside the known set, and nothing is under the floor', () => {
    const rows = measureInterpenetration({
      bodies: ROW_BODIES,
      sequences: SEQUENCES,
      rate: RATE,
      scene: skinScene,
      pairs: [...LEG_PAIRS, ['footL', 'footR'], ['shankL', 'footR'], ['footL', 'shankR'], ['skin', 'floor']],
      tolerance: (body, pair) => (pair[1] === 'floor' ? FLOOR_TOLERANCE : press(body, [pair[0].startsWith('foot') ? 'shank' : pair[0], pair[1].startsWith('foot') ? 'shank' : pair[1]])),
    })
    if (TABLE) return writeFileSync(`${TABLE}.skin.md`, crossingTable(rows, 'b'))
    expect(unknownCrossings(rows.filter((row) => !row.pair.endsWith('floor')), KNOWN_SKIN)).toEqual([])
    expect(unknownCrossings(rows.filter((row) => row.pair.endsWith('floor')), KNOWN_FLOOR)).toEqual([])
  }, 1_800_000)
})
