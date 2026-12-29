import { AUTOMATIC_GUNS, SUBMACHINE_GUNS, magazineGunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { selectorAngle } from '../src/animation/selector'
import places from '../src/data/long-gun-regrips.json'
import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { SELECTOR_TIMES } from '../src/fx/magazine-gun-selector'
import { buildWeaponModelById } from '../src/models'
import { gunInBody } from './support/gun-in-body'
import { SKIN_GIVES, TOUCHES, gripsGun, handOnGun } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

// spec 033: the lever stands where the mode and the safety are, and a digit of the hand on the grip carries it. Every gun the hands work with a lever of three positions falls in here.
const GUNS = [...Object.keys(SUBMACHINE_GUNS), ...Object.keys(AUTOMATIC_GUNS)].filter((id) => {
  const model = buildWeaponModelById(THREE, id, { worn: 'separate' })!
  return worksByMagazine(model) && model.parts.safety && model.parts.selectorStep !== undefined
})
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => ([['third', 'male'], ['third', 'female'], ['first', 'male']] as const).map(([view, sex]) => ({ weapon, side, view, sex }))))
/** What the rule asks for, one after the other, and what the lever is at then. */
const WORK = [['safety_on', 'semi', true], ['safety_off', 'semi', false], ['burst', 'auto', false], ['safety_on', 'auto', true], ['safety_off', 'auto', false], ['single_shots', 'semi', false]] as const
/** From the skin of the digit to the lever it carries, and a hand off its place, metres. */
const ON_LEVER = 0.012
const OFF_MOST = 0.012
/** How deep any of the hand may be in the gun on its way round the grip and back, metres: a frame or two as the thumb comes across behind it. */
const ON_THE_WAY_MOST = 0.0075

type Levers = { act(action: string): boolean; lay(state: { safe: boolean; burst: boolean }): void; readonly safe: boolean; readonly burst: boolean; readonly action: string | null }

describe('the selector of a gun fed by magazines', () => {
  it('has guns to look at, each with its positions in the order the lever has them and the place of the hand written down', () => {
    expect(GUNS.length).toBeGreaterThan(0)
    for (const id of GUNS) {
      const { positions } = magazineGunOf(id)!.selector!, { parts } = buildWeaponModelById(THREE, id)!
      expect([...positions].sort(), id).toEqual(['auto', 'safe', 'semi'])
      // as it turns it goes through them in the order the contract has them
      const at = positions.map((position) => selectorAngle(parts, position === 'auto' ? 'auto' : 'semi', position === 'safe')! * Math.sign(parts.selectorStep!))
      expect(at, id).toEqual([...at].sort((one, other) => one - other))
      for (const side of ['R', 'L'] as const) expect((places as unknown as Record<string, Record<string, Record<string, unknown>>>)[id]?.[side]?.selector, `${id} ${side}`).toBeDefined()
    }
  })

  it.each(GUNS)('%s: the lever is where the state has it when the gun is taken up with one', (weapon) => {
    const { gunner, step, model } = scene(weapon, 'R', 'third')
    const tool = gunner.gun!.tool as unknown as Levers, { parts } = gunner.gun!.tool as unknown as { parts: Parameters<typeof selectorAngle>[0] }
    const drawn = buildWeaponModelById(THREE, weapon)!.parts.safety!.rotation.z
    expect(model()).toBeDefined()
    for (const safe of [true, false]) for (const burst of [true, false]) {
      tool.lay({ safe, burst })
      step(1)
      expect(parts.safety!.rotation.z - drawn).toBeCloseTo(selectorAngle(parts, burst ? 'auto' : 'semi', safe)!, 6)
      expect([tool.safe, tool.burst]).toEqual([safe, burst])
    }
    gunner.dispose()
  })

  it.each(cases)('$weapon $side $view $sex: a digit carries the lever to each position and the hand goes back to its grip', ({ weapon, side, view, sex }) => {
    const { gunner, step, joint, model, part } = scene(weapon, side, view, sex)
    const support = side === 'R' ? 'L' : 'R'
    step(30)
    const tool = gunner.gun!.tool as unknown as Levers, { parts } = gunner.gun!.tool as unknown as { parts: Parameters<typeof selectorAngle>[0] }
    const body = gunner.avatar.root, digit = 'thumb' as const, lever = part('safety'), drawn = lever.rotation.z
    const gun = (): ReturnType<typeof handOnGun> => handOnGun(body, side, model(), part('trigger'))
    const wrong: string[] = [], T = SELECTOR_TIMES
    const wristAt = (): THREE.Vector3 => model().worldToLocal(joint(`wrist${side}`))
    const home = wristAt()
    const rest = gunInBody(body, model()).depth
    let worst = 0, raised = -Infinity, inBody = 0, where = ''
    for (const [action, mode, safe] of WORK) {
      const before = lever.rotation.z
      expect(tool.act(action), action).toBe(true)
      for (let i = 1; i <= Math.ceil(T.seconds * 60) + 1; i++) {
        step(1)
        const time = i / 60, holdsStill = time < T.on
        for (const hand of ['R', 'L'] as const) {
          worst = Math.max(worst, gunner.reach![hand].positionError)
          raised = Math.max(raised, joint(`elbow${hand}`).y - joint(`shoulder${hand}`).y)
        }
        if (holdsStill) expect(lever.rotation.z, 'the lever before the digit is on it').toBeCloseTo(before, 6)
        // the whole way, not only the lever: the thumb comes from one side of the gun to the other
        if (time < T.on || time > T.let) {
          const { digits, palm } = gun()
          for (const [name, { deep, piece }] of Object.entries({ ...digits, palm })) if (deep > ON_THE_WAY_MOST) wrong.push(`${action} ${time.toFixed(2)}s ${name} ${(deep * 1000).toFixed(0)} mm in the ${piece || 'gun'}`)
          continue
        }
        if (i % 3) continue
        const met = gunInBody(body, model())
        if (met.depth > inBody) [inBody, where] = [met.depth, met.part]
        const on = handOnGun(body, side, lever).digits[digit], { digits, palm } = gun()
        const said = `${action} ${time.toFixed(2)}s ${digit} ${(on.gap * 1000).toFixed(0)} mm off the lever, ${gripsGun({ digits, palm }).said}`
        const others = Object.entries(digits).filter(([name, { gap }]) => name !== digit && gap <= TOUCHES.finger).length + (palm.gap <= TOUCHES.palm ? 1 : 0)
        if (on.gap > ON_LEVER || others < 1 || [palm, ...Object.values(digits)].some(({ deep }) => deep > SKIN_GIVES)) wrong.push(said)
        const other = gripsGun(handOnGun(body, support, model(), part('trigger')))
        if (!other.holds) wrong.push(`${action} ${time.toFixed(2)}s support ${other.said}`)
      }
      expect(tool.action).toBeNull()
      expect(lever.rotation.z - drawn, action).toBeCloseTo(selectorAngle(parts, mode, safe)!, 6)
      const back = gripsGun(gun())
      if (!back.holds) wrong.push(`${action} done ${back.said}`)
    }
    step(30)
    expect(wrong).toEqual([])
    expect(worst, 'metres a hand is off its place').toBeLessThan(OFF_MOST)
    expect(inBody, `metres in the ${where}, ${rest.toFixed(3)} at rest`).toBeLessThan(Math.max(rest, 0) + 0.004)
    expect(raised, 'an elbow over its shoulder, metres').toBeLessThan(0)
    expect(wristAt().distanceTo(home), 'metres the hand is off its grip at the end').toBeLessThan(0.003)
    gunner.dispose()
  })
})
