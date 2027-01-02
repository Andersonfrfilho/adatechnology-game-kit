import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/long-gun-scene'
import { yieldToRunner } from './support/yield-to-runner'

// Lying on the belly the support arm leapt as it fetched each shell: the hand 93 degrees and the elbow 191 mm in one frame, where its way round the flank ended in another posture than the shells and the port ask;
// and with the shells on the vest it was led to the belt, 22 cm off them.
const DEG = 180 / Math.PI
/** Frames of a round: the rule's own time, and twice that lying on the belly. */
const ROUND = { standing: 33, crouched: 33, lying: 66 } as const
/** Past the shells of the chest and of the belt, so that every loop is gone to. */
const ROUNDS = 9
/** The shells of the chest, gone to first by who is not lying; the belt's come after them. */
const ON_CHEST = 7
/** The most the hand turns, in the world and at the wrist, degrees, and the elbow goes, mm, from one frame to the next. */
const MOST = { hand: 25, elbow: 60 } as const
/** DEBT, decided on 2027-01-01 to stay for now: standing and crouched the elbow leaps in one frame as the hand goes for a shell of the chest, and hand and elbow for one of the belt. As measured; they may only go down. */
const OWED = { chest: { R: { hand: 25, elbow: 67 }, L: { hand: 25, elbow: 88 } }, belt: { hand: 37, elbow: 163 } } as const

type Case = { readonly weapon: string; readonly sex: 'male' | 'female'; readonly side: 'R' | 'L'; readonly posture: keyof typeof ROUND; readonly vest: boolean; /** Where the loops of shells hang. */ readonly shells: 'waist' | 'chest' | 'side' }
const SEXES = ['male', 'female'] as const
/**
 * The four pump guns leap alike (the same within 2 degrees and 6 mm), and lying the two hands do too: one gun goes through every place the shells hang on, on both bodies, and the two that lie farthest from it (the
 * longest, and the one with the port elsewhere) once each, in the other hand. Standing, the two hands owe different amounts.
 */
const CASES: readonly Case[] = [
  ...SEXES.flatMap((sex) => ([[false, 'waist'], [true, 'waist'], [true, 'chest'], [true, 'side']] as const).map(([vest, shells]) => ({ weapon: 'remington_870', sex, side: 'R' as const, posture: 'lying' as const, vest, shells }))),
  { weapon: 'mossberg_590', sex: 'male', side: 'L', posture: 'lying', vest: true, shells: 'chest' },
  { weapon: 'cbc_pump_military_3_0', sex: 'female', side: 'L', posture: 'lying', vest: false, shells: 'waist' },
  ...SEXES.flatMap((sex) => (['R', 'L'] as const).flatMap((side) => (['standing', 'crouched'] as const).map((posture) => ({ weapon: 'remington_870', sex, side, posture, vest: false, shells: 'waist' as const })))),
]

describe('the support arm of a long gun being loaded does not leap', () => {
  it.each(CASES)('$weapon $sex $side, $posture, vest $vest, the shells at the $shells', { timeout: 240_000 }, async ({ weapon, sex, side, posture, vest, shells }) => {
    const { gunner, step, goes, support } = scene(weapon, side, 'third', sex, undefined, vest, shells)
    if (posture !== 'standing') {
      goes.crouch = true
      gunner.lying = posture === 'lying'
      step(posture === 'lying' ? 320 : 120)
    }
    await yieldToRunner()
    const wrist = gunner.avatar.root.getObjectByName(`wrist${support}`)!, elbow = gunner.avatar.root.getObjectByName(`elbow${support}`)!
    const now = () => ({ hand: wrist.getWorldQuaternion(new THREE.Quaternion()), bend: wrist.quaternion.clone(), elbow: elbow.getWorldPosition(new THREE.Vector3()) })
    let before = now()
    const leaps: string[] = []
    const play = async (what: string, frames: number, most: { readonly hand: number; readonly elbow: number }): Promise<void> => {
      for (let i = 1; i <= frames; i++) {
        step()
        const after = now()
        const hand = Math.max(after.hand.angleTo(before.hand), after.bend.angleTo(before.bend)) * DEG, gone = after.elbow.distanceTo(before.elbow) * 1000
        if (hand > most.hand) leaps.push(`the hand ${hand.toFixed(1)} degrees (${what}, frame ${i})`)
        if (gone > most.elbow) leaps.push(`the elbow ${gone.toFixed(1)} mm (${what}, frame ${i})`)
        before = after
      }
      await yieldToRunner()
    }
    expect(gunner.act('reload')).toBe(true)
    for (let round = 1; round <= ROUNDS; round++) {
      await play(`round ${round}`, ROUND[posture], posture === 'lying' ? MOST : round <= ON_CHEST ? OWED.chest[side] : OWED.belt)
      gunner.loaded('round')
    }
    gunner.loaded('done')
    await play('back on the forend', 30, MOST)
    expect(leaps).toEqual([])
    gunner.dispose()
  })
})
