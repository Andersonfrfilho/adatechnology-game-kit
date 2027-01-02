import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { REVOLVER_CLOSE_SECONDS, REVOLVER_OPEN_SECONDS, WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { CYLINDER_SWAP, ROUND_TRIP, roundsReload } from '../src/fx/sidearm-cylinder'
import { hasWeaponModel } from '../src/models'
import { throughGun } from './support/through-gun'
import { posedWith } from './support/thumb-on-gun'

/** The reload of every revolver one round at a time (spec 032, T4.1 to T4.3 and T4.5): only the cases leave, one trip of the hand a round, what is in stays when the rule cuts it short. */
const FRAME = 1 / 60
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)
const cases = revolvers.flatMap((id) => (['R', 'L'] as const).flatMap((side) => [false, true].map((inView) => ({ id, side, inView }))))
/** As `handgun-fingers-clear` has it for a hand at work. */
const WORKED_MOST = 0.0095
const MEASURED_MOST = 0.05

const start = (id: string, side: 'R' | 'L', inView: boolean, left: number) => {
  const heard: string[] = []
  const gun = createBodyGuns()
  gun.lend({ audio: () => ({ cue: (name: string) => heard.push(name), casing: () => heard.push('casing'), thud: () => heard.push('thud') }) as never, aim: () => 0, surface: () => undefined })
  const made = gun.create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist', rounds: left })!
  const posed = posedWith(skeleton, made, FRAME, inView)
  for (let i = 0; i < 90; i++) posed.step()
  return { ...posed, tool: made.tool, heard }
}
const live = (rounds: readonly THREE.Object3D[]): number => rounds.filter(({ visible }) => visible).length

describe('a revolver loaded one round at a time on a body', () => {
  it('has revolvers to check', () => expect(revolvers.length).toBeGreaterThanOrEqual(6))

  it('takes the seconds the rule gives it to open, for each round and to close', () => {
    expect(CYLINDER_SWAP.back).toBeCloseTo(REVOLVER_OPEN_SECONDS, 9)
    expect(CYLINDER_SWAP.end - CYLINDER_SWAP.let).toBeCloseTo(REVOLVER_CLOSE_SECONDS, 9)
  })

  it.each(cases)('$id in the $side hand (own eyes: $inView): the live ones stay and each other one is carried in', ({ id, side, inView }) => {
    const chambers = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!.tool.parts.chambers!.length
    // two live rounds left in it
    const left = 2, count = chambers - left
    const { tool, step, rig, heard, posed } = start(id, side, inView, left)
    const { rounds, cylinder } = tool.parts
    expect(live(rounds!)).toBe(left)
    expect(tool.act('reload', undefined, undefined, count)).toBe(true)
    const { end, seats } = roundsReload(count)
    const other = side === 'R' ? 'L' : 'R'
    let time = 0, fewest = left, loaders = 0, deep = 0, where = '', support = 0
    const carried: number[] = []
    let inHandBefore = false, fromRule = left
    while (tool.action) {
      step()
      // the room poses the body before the weapon's frame too: what is seen must not depend on which comes last
      tool.update(0, { fired: 0, reloading: false })
      time += FRAME
      // the rule puts each one in as its trip ends
      while (fromRule < chambers && time >= CYLINDER_SWAP.back + (fromRule - left + 1) * ROUND_TRIP.seconds) tool.loadedRounds(++fromRule)
      fewest = Math.min(fewest, live(rounds!))
      let single = false
      tool.model.traverseVisible((node) => {
        if (node.userData['kitOrigin']?.id === 'speed_loader') loaders++
        if (node.name === 'revolver-round') single = true
      })
      if (single && !inHandBefore) carried.push(time)
      inHandBefore = single
      if (cylinder) {
        const s = (time - CYLINDER_SWAP.back) / ROUND_TRIP.seconds
        const at = s - Math.floor(s)
        if (s >= 0 && s < count && at > ROUND_TRIP.take + 0.05 && at < ROUND_TRIP.seated) support = Math.max(support, rig.reach[other].positionError)
      }
      // the trips are the new poses; the opening and the closing are those of the reload with the loader. From the second frames off the rod on, the support hand only
      const gone = time - CYLINDER_SWAP.back
      if (gone > 0.04 && gone < count * ROUND_TRIP.seconds && Math.round(time / FRAME) % 3 === 0) {
        const found = throughGun(skeleton, posed, tool, other)
        // past a few centimetres the measure is of an open shell (a line through it counts one way only), not of a finger
        if (found.deep < MEASURED_MOST && found.deep > deep) [deep, where] = [found.deep, `${found.bone} in ${found.piece} at ${time.toFixed(2)}`]
      }
      expect(time).toBeLessThan(end + 0.2)
    }
    expect(fewest, 'the live rounds never leave the cylinder').toBe(left)
    expect(loaders, 'no speed loader is seen').toBe(0)
    expect(carried, 'one trip with a round in the hand each').toHaveLength(count)
    expect(heard.filter((name) => name === 'casing'), 'only the spent cases fall').toHaveLength(count)
    expect(heard.filter((name) => name === 'shell_insert'), 'a sound a round').toHaveLength(count)
    expect(heard).not.toContain('speedloader')
    for (const name of ['cylinder_open', 'cylinder_eject', 'cylinder_close']) expect(heard).toContain(name)
    expect(seats(count - 1)).toBeLessThan(end)
    expect(support, 'the hand is where the round is').toBeLessThan(0.012)
    expect(deep, where).toBeLessThanOrEqual(WORKED_MOST)
    step()
    expect(live(rounds!)).toBe(chambers)
    expect(tool.parts.crane!.rotation.x).toBe(0)
  }, 60000)

  it.each(revolvers)('%s cut short after the third round keeps three', (id) => {
    const { tool, step, heard } = start(id, 'R', false, 0)
    const { rounds, chambers } = tool.parts
    expect(tool.act('reload', undefined, undefined, chambers!.length)).toBe(true)
    let time = 0, loaded = 0
    // the trigger, a little into the trip for the fourth
    while (time < CYLINDER_SWAP.back + 3.3 * ROUND_TRIP.seconds) {
      step()
      time += FRAME
      while (loaded < 3 && time >= CYLINDER_SWAP.back + (loaded + 1) * ROUND_TRIP.seconds) tool.loadedRounds(++loaded)
    }
    tool.cut()
    let more = 0
    while (tool.action) {
      step()
      more += FRAME
      expect(more).toBeLessThan(1.2)
    }
    step()
    expect(live(rounds!)).toBe(3)
    expect(heard.filter((name) => name === 'shell_insert')).toHaveLength(3)
    expect(heard).toContain('cylinder_close')
    expect(tool.parts.crane!.rotation.x).toBe(0)
  })

  it.each(revolvers)('%s cut short keeps a round already seated, and lets the one in the hand fall', (id) => {
    for (const { share, kept, fallen } of [{ share: 0.95, kept: 1, fallen: 0 }, { share: 0.7, kept: 0, fallen: 1 }]) {
      const { tool, step, heard } = start(id, 'R', false, 0)
      const { rounds, chambers } = tool.parts
      expect(tool.act('reload', undefined, undefined, chambers!.length)).toBe(true)
      for (let time = 0; time < CYLINDER_SWAP.back + share * ROUND_TRIP.seconds; time += FRAME) step()
      // the rule has the seated one: it counts it as the trigger cuts in (`weapon-firearm.ts`)
      tool.loadedRounds(kept)
      const cases = heard.filter((name) => name === 'casing').length
      tool.cut()
      for (let frame = 0; frame < 150; frame++) step()
      expect(live(rounds!), `cut at ${share} of the trip`).toBe(kept)
      expect(heard.filter((name) => name === 'casing').length - cases, `falls, cut at ${share} of the trip`).toBe(fallen)
    }
  }, 60000)

  it.each(revolvers)('%s asks for the speed loader only while the pouch holds one', (id) => {
    const { tool, step } = start(id, 'R', false, 0)
    let used = 0
    while (tool.loadsWhole && used < 6) {
      expect(tool.act('reload')).toBe(true)
      while (tool.action) step()
      used++
    }
    expect(used, 'as many whole reloads as loaders carried').toBeGreaterThan(0)
    expect(tool.spares).toBe(0)
    expect(tool.loadsWhole).toBe(false)
    tool.restock()
    expect(tool.loadsWhole).toBe(true)
  }, 60000)
})
