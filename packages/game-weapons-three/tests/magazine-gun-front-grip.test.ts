import { ATTACHMENTS, AUTOMATIC_GUNS, CALIBERS, SUBMACHINE_GUNS, WEAPONS, canFit } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { buildWeaponModelById } from '../src/models'
import { gunInBody } from './support/gun-in-body'
import { SKIN_GIVES, gripsGun, handOnGun } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

// spec 033: with a grip fitted under the handguard the support hand is on it, its fingers closed round it; with it off, the hand is on the handguard again. Every gun the hands work and every grip it takes falls in here.
const CATALOGUE = new Map(ATTACHMENTS.map((def) => [def.id, def]))
const GUNS = [...Object.keys(SUBMACHINE_GUNS), ...Object.keys(AUTOMATIC_GUNS)].filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!))
const pairs = GUNS.flatMap((weapon) => {
  const def = WEAPONS.find(({ id }) => id === weapon)!, { action } = def
  const caliber = (action.kind === 'firearm' ? CALIBERS.find(({ id }) => id === action.caliber) : undefined) ?? null
  return ATTACHMENTS.filter((part) => part.kind === 'grip' && canFit(def, part, [], { caliber, catalogue: CATALOGUE }).ok).map((part) => ({ weapon, grip: part.id, mount: part.mounts[0]! }))
})
const cases = pairs.flatMap((pair) => ([['R', 'third', 'male'], ['R', 'third', 'female'], ['R', 'first', 'male'], ['L', 'third', 'male'], ['L', 'third', 'female']] as const).map(([side, view, sex]) => ({ ...pair, side, view, sex })))
/** The wrist from where it was before, metres: the arm comes back from the grip with its elbow elsewhere, and the hand takes up another part of its turn round the handguard (measured 0.4 to 12 mm). That it holds it is asked apart. */
const BACK = 0.015

describe('the support hand on a grip fitted under the handguard', () => {
  it('has grips to hold', () => {
    expect(new Set(pairs.map(({ grip }) => grip)).size).toBeGreaterThan(0)
  })

  it.each(cases)('$weapon with $grip, $side $view $sex: the fingers close round it, and the handguard has the hand back without it', ({ weapon, grip, mount, side, view, sex }) => {
    const { gunner, step, joint, model, part } = scene(weapon, side, view, sex)
    const support = side === 'R' ? 'L' : 'R', body = gunner.avatar.root
    const wristAt = (): THREE.Vector3 => model().worldToLocal(joint(`wrist${support}`))
    // what it ships with is on it, as in a game
    const own = WEAPONS.find(({ id }) => id === weapon)!.fitted ?? []
    gunner.fitted(own)
    step(60)
    const home = wristAt(), rest = gunInBody(body, model()).depth
    const without = new Set<THREE.Object3D>()
    model().traverse((node) => void without.add(node))
    gunner.fitted([...own.filter((one) => one.mount !== mount), { id: grip, mount }] as never)
    step(60)
    const added: THREE.Object3D[] = []
    model().traverse((node) => void (!without.has(node) && added.push(node)))
    const piece = added.find((node) => !added.includes(node.parent!))!
    const tool = gunner.gun!.tool as unknown as { act(action: string): boolean; readonly action: string | null; supported: object | null }
    expect(tool.supported).not.toBeNull()
    const wrong: string[] = []
    let raised = -Infinity, short = 0
    const look = (when: string): void => {
      const on = handOnGun(body, support, piece), whole = handOnGun(body, support, model(), part('trigger'))
      const said = `${when}: ${gripsGun(on).said}, deepest ${(Math.max(whole.palm.deep, ...Object.values(whole.digits).map(({ deep }) => deep)) * 1000).toFixed(1)}`
      if (!gripsGun(on).holds) wrong.push(said)
      if ([whole.palm, ...Object.values(whole.digits)].some(({ deep }) => deep > SKIN_GIVES)) wrong.push(`in the gun, ${said}`)
      for (const hand of ['R', 'L'] as const) {
        short = Math.max(short, gunner.reach![hand].positionError)
        raised = Math.max(raised, joint(`elbow${hand}`).y - joint(`shoulder${hand}`).y)
      }
      if (process.env.SAY) console.log('FG', weapon, side, view, sex, said, 'angle', (gunner.reach![support].angleError * 57.3).toFixed(0), 'pos', (gunner.reach![support].positionError * 1000).toFixed(0))
    }
    look('at the shoulder')
    expect(gunInBody(body, model()).depth, 'metres in the body').toBeLessThan(Math.max(rest, 0) + 0.004)
    expect(tool.act('inspect')).toBe(true)
    for (let i = 0; i < 400 && tool.action; i++) {
      step(1)
      if (i % 12 === 0) look(`looked over, frame ${i}`)
    }
    expect(tool.action).toBeNull()
    step(30)
    expect(wrong).toEqual([])
    expect(short, 'metres a hand is off its place').toBeLessThan(0.012)
    expect(raised, 'an elbow over its shoulder, metres').toBeLessThan(0)
    gunner.fitted([...own])
    step(60)
    expect(tool.supported).toBeNull()
    const back = gripsGun(handOnGun(body, support, model(), part('trigger')))
    expect(back.holds, back.said).toBe(true)
    if (process.env.SAY) console.log('BK', weapon, side, view, sex, wristAt().distanceTo(home))
    expect(wristAt().distanceTo(home), 'metres the hand is off the handguard').toBeLessThan(BACK)
    gunner.dispose()
  })
})
