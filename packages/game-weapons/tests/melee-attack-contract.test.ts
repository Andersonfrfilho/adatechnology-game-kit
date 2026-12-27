/**
 * Every melee family declares its blows as attacks (specs/golpe-na-mira-design.md §2.8): the part that meets the target, the stroke's shape and the body's commit, per family and
 * never per weapon. The blows a host cycles through are read from the attacks, the sweep a blow marks a surface with is the attack's, and no timing of the blow is written in the
 * weapon's data: the phases are the clip's.
 */
import { describe, expect, it } from 'vitest'

import familiesJson from '../src/data/melee-families.json'
import { MELEE_FAMILIES, MOTION_SWEEPS, sweepOf } from '../src'
import type { MeleeAttack } from '../src'

const SHARE_FIELDS = ['hipTurn', 'chestTurn', 'turnShare', 'lean', 'followTurn'] as const

const checkAttack = (family: string, attack: MeleeAttack): void => {
  const where = `${family}/${attack.id}`
  expect(['primary', 'secondary'], where).toContain(attack.button)
  expect(attack.clip, where).toMatch(/\S/)
  expect(attack.seconds, where).toBeGreaterThan(0)
  expect(['edge', 'head', 'point', 'haft', 'pommel'], where).toContain(attack.with)
  expect(['slash', 'blunt', 'pierce'], where).toContain(attack.damage)
  expect(['stop', 'rebound', 'bite'], where).toContain(attack.afterContact)
  // never refused: a blow too near for its part closes on the haft or the pommel
  expect(['haft', 'pommel'], where).toContain(attack.closeWith)
  const stroke = attack.stroke
  expect(['arc', 'thrust'], where).toContain(stroke.path)
  expect(['shoulder', 'shoulders'], where).toContain(stroke.pivot)
  if (stroke.path === 'arc') expect(Math.hypot(stroke.sweep?.right ?? 0, stroke.sweep?.up ?? 0), `${where}: an arc sweeps across what it meets`).toBeGreaterThan(0.5)
  else expect(stroke.sweep, `${where}: a thrust runs along the aim, it sweeps across nothing`).toBeUndefined()
  expect(stroke.windUpTurn, `${where}: the stroke starts behind the impact`).toBeGreaterThan(0)
  expect(stroke.followTurn, where).toBeGreaterThanOrEqual(0)
  expect(stroke.wristLag, where).toBeGreaterThanOrEqual(0)
  if (stroke.path === 'thrust') expect(stroke.wristLag, `${where}: a thrust has no wrist lag`).toBe(0)
  expect(stroke.extension, where).toBeGreaterThanOrEqual(0)
  expect(stroke.extension, where).toBeLessThanOrEqual(1)
  for (const field of SHARE_FIELDS) {
    expect(attack.commit[field], `${where}: commit.${field} is a share`).toBeGreaterThanOrEqual(0)
    expect(attack.commit[field], `${where}: commit.${field} is a share`).toBeLessThanOrEqual(1)
  }
  expect(['when-short', 'never'], where).toContain(attack.commit.step)
}

describe('the melee attack contract', () => {
  it('every family declares its attacks with every field, per family', () => {
    for (const family of MELEE_FAMILIES) {
      expect(family.attacks.length, family.id).toBeGreaterThan(0)
      for (const attack of family.attacks) checkAttack(family.id, attack)
    }
  })

  it('the blows a host cycles through are the attacks, in order', () => {
    for (const family of MELEE_FAMILIES) {
      expect(family.blows).toEqual(family.attacks.map((attack) => ({ clip: attack.clip, motion: attack.id, seconds: attack.seconds })))
    }
  })

  it('the sweep of a blow is its attack\'s', () => {
    const forward = [0, 0, -1] as const
    for (const family of MELEE_FAMILIES) {
      for (const attack of family.attacks) {
        const share = attack.stroke.sweep
        expect(MOTION_SWEEPS[attack.id], attack.id).toEqual(share)
        if (!share) {
          expect(sweepOf(attack.id, forward), attack.id).toBeUndefined()
          continue
        }
        const sweep = sweepOf(attack.id, forward)!
        const length = Math.hypot(share.right, share.up)
        // the striker's right, looking down -z, is +x
        expect(sweep[0], attack.id).toBeCloseTo(share.right / length, 6)
        expect(sweep[1], attack.id).toBeCloseTo(share.up / length, 6)
      }
    }
  })

  it('no timing of a blow is written in the weapon data: the phases are the clip\'s', () => {
    const text = JSON.stringify(familiesJson)
    for (const word of ['windUp"', 'impact"', 'followThrough"', 'strike"', 'blows"']) expect(text, word).not.toContain(`"${word}`)
  })
})
