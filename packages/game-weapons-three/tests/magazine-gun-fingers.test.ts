import { SUBMACHINE_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { buildWeaponModelById } from '../src/models'
import { scene } from './support/long-gun-scene'

// spec 033: the hand on the grip of a gun fed by magazines. Every gun the hands work falls in here.
const GUNS = Object.keys(SUBMACHINE_GUNS).filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!))
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).map((side) => ({ weapon, side })))

describe('the fingers of a gun fed by magazines', () => {
  // the first scene of the file builds what all the others share (some seconds, three times that on a loaded CI runner): it is paid here, not out of the deadline of the first case
  beforeAll(() => {
    const { weapon, side } = cases[0]!
    const { gunner, step } = scene(weapon, side, 'third', 'male')
    step(60)
    gunner.dispose()
  }, 60000)

  it.each(cases)('$weapon $side: the index at the trigger, off it while the magazine is changed, the other fingers closed', ({ weapon, side }) => {
    const { gunner, step, joint, part } = scene(weapon, side, 'third', 'male')
    step(60)
    const trigger = part('trigger')
    const gap = (finger: string): number => joint(`${finger}DIP${side}`).distanceTo(trigger.getWorldPosition(new THREE.Vector3()))
    const out = (finger: string): number => joint(`${finger}DIP${side}`).distanceTo(joint(`wrist${side}`))
    const on = gap('index')
    const fist = ['middle', 'ring', 'little'].map(out)
    expect(gunner.act('reload')).toBe(true)
    step(60)
    const off = gap('index')
    step(150)
    expect(on, 'the index at the trigger, metres').toBeLessThan(0.04)
    expect(off - on, 'the index leaves the trigger, metres').toBeGreaterThan(0.015)
    expect(gap('index'), 'and comes back').toBeLessThan(on + 0.005)
    for (const [i, length] of fist.entries()) expect(length, `finger ${i} round the grip, metres from the wrist`).toBeLessThan(0.13)
    gunner.dispose()
  })
})
