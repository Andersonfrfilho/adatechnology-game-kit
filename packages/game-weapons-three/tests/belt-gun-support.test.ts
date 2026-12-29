import { AUTOMATIC_GUNS } from '@adatechnology/game-weapons'
import { describe, expect, it } from 'vitest'

import { gripsGun, handOnGun } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

/** The guns fed by a belt that are shouldered: a heavy one is fired from its mount. */
const GUNS = Object.entries(AUTOMATIC_GUNS).filter(([, gun]) => gun.feed === 'belt' && gun.class !== 'heavy_machine_gun').map(([weapon]) => weapon)

/** The ones whose support hand does not hold yet: the list only gets shorter. */
const OPEN: Readonly<Record<string, readonly string[]>> = {
  'R male': ['pkm', 'm60'],
  'R female': ['pkm', 'm60'],
  'L male': ['pkm', 'm60'],
  'L female': ['pkm', 'm60', 'fn_mag', 'fn_m240b', 'mg42'],
}

/** At the shoulder, the support hand lies on the gun and closes round it: open and flat under it, it is not in the gun, and holds nothing. */
describe('the support hand of a gun fed by a belt', () => {
  it.each([['R', 'male'], ['R', 'female'], ['L', 'male'], ['L', 'female']] as const)('%s %s: the palm on it and the fingers round it', (side, sex) => {
    // one body for them all: to build it is most of the time
    const { gunner, step, model, part } = scene(GUNS[0]!, side, 'third', sex)
    const loose: Record<string, string> = {}
    for (const weapon of GUNS) {
      gunner.hold(weapon)
      step(90)
      const held = gripsGun(handOnGun(gunner.avatar.root, side === 'R' ? 'L' : 'R', model(), part('trigger')))
      if (!held.holds) loose[weapon] = held.said
    }
    gunner.dispose()
    expect(Object.keys(loose), `mm from the skin to the gun, ! in it: ${JSON.stringify(loose, null, 1)}`).toEqual(OPEN[`${side} ${sex}`])
  }, 120000)
})
