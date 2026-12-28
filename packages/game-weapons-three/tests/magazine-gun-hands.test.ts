import { AUTOMATIC_GUNS, SUBMACHINE_GUNS, WEAPONS, magazineGunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { buildWeaponModelById } from '../src/models'
import { scene } from './support/long-gun-scene'

// spec 033: a gun fed by magazines whose magazine and handle are drawn as parts is reloaded by the hands. Every gun that comes to have both falls in here.
const GUNS = [...Object.keys(SUBMACHINE_GUNS), ...Object.keys(AUTOMATIC_GUNS)].filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!))
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['reload', 'reload_empty'] as const).map((action) => ({ weapon, side, action }))))
/** The shares of a reload in which the hand is on the gun or on the belt: the handle, the old magazine, the new one in its sleeve and in the well. Between them it is in the air, and what it carries goes with it (`follow`). */
const HOLDS = { reload: [[0.16, 0.26], [0.49, 0.54], [0.75, 0.84]], reload_empty: [[0.16, 0.42], [0.57, 0.6], [0.76, 0.82]] } as const
const secondsOf = (weapon: string): number => (WEAPONS.find(({ id }) => id === weapon)!.action as { timings?: { reload?: number } }).timings?.reload ?? 2.5

describe('a gun fed by magazines in the hands', () => {
  it('has guns to look at', () => expect(GUNS.length).toBeGreaterThan(0))

  it.each(cases)('$weapon $side $action: the support hand gets everywhere it is asked, the magazine and the handle are back at the end', ({ weapon, side, action }) => {
    const { gunner, step, part, joint } = scene(weapon, side, 'third', 'male')
    step(60)
    const other = side === 'R' ? 'L' : 'R'
    const mag = part('mag'), handle = part('boltHandle')
    const rest = { mag: mag.position.clone(), handle: handle.position.clone() }
    let out = 0, drawn = 0, worst = 0, at = 0, jump = 0, astray = 0, raised = -1, raisedAt = 0
    const elbows: string[] = []
    const was = new THREE.Vector3(), now = new THREE.Vector3()
    const hand = gunner.avatar.root.getObjectByName(`wrist${other}`)!
    hand.getWorldPosition(was)
    expect(gunner.act(action)).toBe(true)
    const frames = Math.ceil(secondsOf(weapon) * 60)
    const misses: string[] = []
    for (let i = 0; i < frames; i++) {
      step(1)
      out = Math.max(out, mag.position.distanceTo(rest.mag))
      drawn = Math.max(drawn, handle.position.distanceTo(rest.handle))
      const miss = gunner.reach![other].positionError
      const isHolding = HOLDS[action].some(([from, to]) => i / frames >= from && i / frames <= to)
      if (isHolding && miss > worst) [worst, at] = [miss, i / frames]
      astray = Math.max(astray, miss)
      if (i % 8 === 0) misses.push(`${(i / frames).toFixed(2)}:${Math.round(miss * 1000)}`)
      const over = joint(`elbow${other}`).y - joint(`shoulder${other}`).y
      // the slap comes from over a gun held at the eyes: the elbow goes up with it, and only then
      const above = over - (action === 'reload_empty' && i / frames > 0.8 ? 0.05 : 0)
      if (above > raised) [raised, raisedAt] = [above, i / frames]
      if (i % 8 === 0) elbows.push(`${(i / frames).toFixed(2)}:${Math.round(over * 100)}`)
      hand.getWorldPosition(now)
      jump = Math.max(jump, now.distanceTo(was))
      was.copy(now)
    }
    step(30)
    expect(out, 'the magazine leaves the gun').toBeGreaterThan(0.1)
    const { holdsOpen, closes } = magazineGunOf(weapon)!
    expect(drawn > 0.03, 'only a dry gun has its handle drawn, and one whose bolt stays open only where the handle lets it go').toBe(action === 'reload_empty' && (holdsOpen === false || closes === 'handle'))
    expect(mag.position.distanceTo(rest.mag)).toBeLessThan(1e-6)
    expect(handle.position.distanceTo(rest.handle)).toBeLessThan(1e-6)
    expect(jump, 'metres in a frame').toBeLessThan(0.095)
    expect(worst, `at ${at.toFixed(2)} | ${misses.join(' ')}`).toBeLessThan(0.012)
    expect(raised, `the elbow over the shoulder at ${raisedAt.toFixed(2)} | ${elbows.join(' ')}`).toBeLessThan(0.07)
    expect(astray, 'metres off its way in the air').toBeLessThan(0.05)
    gunner.dispose()
  })
})
