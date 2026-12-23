import type { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'

/**
 * The player's kicks go to the region of the body the aim points at, as the punches (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"): the foot or the shin on the skin of that region, the
 * standing foot where it is, the leg out of the body on its way, and in the first person as in the third.
 */

/** The most the skin of the foot may be from the drawn skin at the contact, the leg in the body on its way, and the standing foot off its place (metres). */
const ON_SKIN = 0.03
const INSIDE = 0.02
const STANDS = 0.02

type Kind = 'front' | 'side' | 'round'
const LEGS = ['thighL', 'thighR', 'shinL', 'shinR'] as const
const ALL = ['chest', 'stomach', 'ribsL', 'ribsR', 'pelvis', ...LEGS] as const

let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
}, 600000)

const cm = (m: number): string => (m * 100).toFixed(1)

/** Kicks each region and lists what is wrong; `exact`: the region under the aim is the one struck (else the nearest the leg gets to). */
const check = (id: string, kind: Kind, at: number, regions: readonly pure.AimRegion[], exact: boolean, view: 'first' | 'third' = 'first'): string[] => {
  const { play, room, frames, placeOf, standAt, rested } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  const wrong: string[] = []
  for (const region of regions) {
    rested(id)
    room.setCameraMode(view)
    const aim = (): void => (view === 'third' ? kicks.crosshairAt(id, at, placeOf(id, region)) : standAt(id, at, placeOf(id, region)))
    aim()
    frames(20)
    aim()
    frames(1)
    const shot = kicks.kick(id, kind)
    room.setCameraMode('first')
    const row = `${kind} ${id} ${at} m ${view}: ${region} -> ${shot.region}${shot.landed ? '' : ' missed'}, contact ${cm(shot.contact)}, inside ${cm(shot.deepest)}, standing foot ${cm(shot.slid)} cm`
    console.log(row)
    if (!shot.landed || (exact && shot.region !== region) || shot.contact > ON_SKIN || shot.deepest > INSIDE || shot.slid > STANDS) wrong.push(row)
  }
  return wrong
}

describe('the kicks go to the region under the aim', () => {
  it('the front kick, at 0.8 m, on every region it takes', () => {
    expect(check('average_f', 'front', 0.8, ALL, true)).toEqual([])
  }, 600000)
  it('the front kick, at 0.6 m: the legs, and the nearest it gets to of the trunk', () => {
    expect([...check('tall_m', 'front', 0.6, ['shinL', 'shinR'], true), ...check('tall_m', 'front', 0.6, ['chest', 'pelvis', 'thighL'], false)]).toEqual([])
  }, 600000)
  it('the front kick in the third person', () => {
    expect(check('elder_m', 'front', 0.8, ['chest', 'pelvis', 'thighL', 'shinR'], true, 'third')).toEqual([])
  }, 600000)
})
