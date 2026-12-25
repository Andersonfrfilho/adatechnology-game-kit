import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { HANDGUNS, handgunOf } from '@adatechnology/game-weapons'

import { createBodyGuns } from '../src'
import { posedWith } from './support/thumb-on-gun'
import { throughGun } from './support/through-gun'

// Owner, 2026-12-23: "animação de destrava com a arma em duas mãos não funcionam": with a gun in each hand the levers and the hammer moved by themselves. The hand that has the gun goes round
// the grip until its own thumb (its index, for a lever on that side) is on the part, works it and comes back.
const FRAME = 1 / 60
/** How far the end of the digit may be from its place on the part it works, metres. */
const ON_IT = 0.008
/** The safety of a Desert Eagle is high on its slide, far from the grip: the one the thumb of a hand alone barely gets to, as on the real one. */
const FAR: Readonly<Record<string, number>> = { desert_eagle_mark_xix: 0.0115 }
/** How deep a finger may be in the drawn gun meanwhile, metres: the pad of a thumb gives on a hammer it draws back. */
const THROUGH = { still: 0.0085, passing: 0.0092 } as const
/** Off by default, and its thumb (left on the stock Taurus frame) does not get to its safety. */
const OUT_OF_REACH = ['taurus_ts9']
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const worked = Object.keys(HANDGUNS).filter((id) => !OUT_OF_REACH.includes(id)).filter((id) => handgunOf(id)!.safety || handgunOf(id)!.decocker || handgunOf(id)!.selector || handgunOf(id)!.hammer === 'exposed')

describe('a gun held by one hand alone', () => {
  it('knows where the hand goes for every part: looking for it takes seconds', () => {
    const missing = worked.flatMap((id) => (['R', 'L'] as const).flatMap((side) => createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!.tool.digits!.working
      .flatMap(({ regrips }) => Object.entries(regrips ?? {}).filter(([, part]) => !part!.place).map(([name]) => `${id} ${side} ${name}`))))
    expect(missing).toEqual([])
  })

  it.each(worked.flatMap((id) => (['R', 'L'] as const).flatMap((side) => (['body', 'eyes'] as const).map((view) => ({ id, side, view })))))('$id in the $side hand, by the $view: its own digit works the levers and the hammer', ({ id, side, view }) => {
    const gun = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!
    const { tool } = gun
    // the points of the digits are given in the grip as it is asked for, before the hand is seated on it
    const asked = { offset: tool.working.offset.clone(), quaternion: tool.working.quaternion.clone() }
    const { step, posed } = posedWith(skeleton, gun, FRAME, view === 'eyes')
    tool.alone = true
    for (let i = 0; i < 40; i++) step()
    const contract = handgunOf(id)!, wrong: string[] = []
    const offOf = (name: string, end: 'from' | 'to'): number => {
      const digit = tool.digits!.working.find(({ regrips }) => regrips?.[name])!
      const tip = skeleton.index.get(`${digit.digit === 'index' ? 'indexDIP' : 'thumbIP'}${side}`)! * 3
      const point = new THREE.Vector3(...(digit.regrips![name]![end] as [number, number, number])).applyQuaternion(asked.quaternion).add(asked.offset).applyQuaternion(tool.placed!.quaternion).add(tool.placed!.offset)
      return point.distanceTo(new THREE.Vector3(posed.end[tip]!, posed.end[tip + 1]!, posed.end[tip + 2]!))
    }
    const play = (action: Parameters<typeof tool.act>[0], name: string): void => {
      expect(tool.act(action), action).toBe(true)
      const deep = { still: 0, passing: 0 }, piece = { still: '', passing: '' }
      let farthest = 0, there = 0
      for (let i = 0; i < 160 && tool.action; i++) {
        step()
        const now = tool.regrip, on = now !== null && now.share > 0.999
        if (on && (now.along < 0.001 || now.along > 0.999)) {
          there++
          farthest = Math.max(farthest, offOf(name, now.along < 0.5 ? 'from' : 'to'))
        }
        if (i % 3) continue
        const met = throughGun(skeleton, posed, tool, side), when = on ? 'still' : 'passing'
        if (met.deep > deep[when]) [deep[when], piece[when]] = [met.deep, `${met.bone} at ${i}`]
      }
      if (!there) wrong.push(`${action}: never there`)
      if (farthest > (FAR[id] ?? ON_IT)) wrong.push(`${action}: ${(farthest * 1000).toFixed(1)} mm from the ${name}`)
      for (const when of ['still', 'passing'] as const) if (deep[when] > THROUGH[when]) wrong.push(`${action}: ${(deep[when] * 1000).toFixed(1)} mm in the gun, ${when}, ${piece[when]}`)
    }
    if (contract.safesOnlyCocked && !tool.cocked) {
      tool.act('cock')
      for (let i = 0; i < 160 && tool.action; i++) step()
    }
    if (contract.safety && !tool.digits!.working.some(({ levers }) => levers?.safety)) {
      play('safety_on', 'safety')
      play('safety_off', 'safety')
    }
    if (contract.selector) play('burst', 'selector')
    if (contract.hammer === 'exposed') {
      // a gun carried cocked has its hammer let down first
      if (tool.cocked) play('decock', contract.decocker ? 'lower' : 'decock')
      play('cock', 'cock')
      if (contract.decocker) play('decock', 'lower')
      else play('decock', 'decock')
    }
    expect(wrong).toEqual([])
  })
})
