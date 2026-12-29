import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { posedWith } from './support/thumb-on-gun'

/** The buttons of every long gun, where its model has them: the finger of the contract gets there, and they move under it. */
const FRAME = 1 / 60
/** How far the end of the digit may be from its place on a button, metres: the handguns' own limit. */
const ON_BUTTON = 0.009
/** Every gun with its own stock, and the 870 with its other one, whose grip is another. */
const HELD = [...Object.keys(LONG_GUNS).map((id) => ({ id, stock: undefined as string | undefined })), { id: 'remington_870', stock: 'stock_870_pistol_synthetic' }]
const bodies = ['average_m', 'average_f'] as const

describe('the buttons of a long gun', () => {
  it.each(HELD.flatMap((held) => (['R', 'L'] as const).flatMap((side) => bodies.map((body) => ({ ...held, side, body })))))('$id $stock in the $side hand of $body: a finger reaches the safety and the release', ({ id, stock, side, body }) => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === body)!))
    const gun = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist', ...(stock ? { stock } : {}) })!
    const { rig, step } = posedWith(skeleton, gun, FRAME)
    for (const name of ['safety', 'lower']) {
      const gaps = [...rig.misses.filter(({ hold }) => hold?.startsWith(`${name}:`)).map(({ gap }) => gap), ...[rig.regrip(name)].flatMap((place) => (place ? [place.gap] : []))]
      expect(gaps.length, name).toBeGreaterThan(0)
      expect(Math.max(...gaps), name).toBeLessThan(ON_BUTTON)
    }
    const { tool } = gun
    const { safetyButton, actionRelease } = tool.parts
    const at = safetyButton!.part.position.clone()
    expect(tool.act('safety_on')).toBe(true)
    let isOn = false
    for (let i = 0; i < 60; i++) {
      step()
      isOn ||= tool.regrip?.name === 'safety' && tool.regrip.share === 1
    }
    expect(safetyButton!.part.position.distanceTo(at), 'the safety pushed').toBeGreaterThan(0.002)
    expect(isOn, 'the hand went to it').toBe(true)
    expect(actionRelease, 'the release is drawn').toBeDefined()
    if (!actionRelease) return
    const rest = actionRelease.part.position.y
    let up = 0
    expect(tool.act('check')).toBe(true)
    for (let i = 0; i < 180; i++) {
      step()
      up = Math.max(up, actionRelease.part.position.y - rest)
    }
    expect(up, 'the release pushed').toBeCloseTo(actionRelease.up, 4)
    expect(actionRelease.part.position.y, 'and back').toBeCloseTo(rest, 6)
  })
})
