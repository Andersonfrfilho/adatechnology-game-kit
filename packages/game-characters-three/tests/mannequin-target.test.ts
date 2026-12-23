import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { EffectRequest, Hit, Vec3 } from '@adatechnology/game-contracts'

import { createMannequinTarget } from '../src/test-area/mannequin-target'
import type { MannequinTarget } from '../src/test-area/mannequin-target'

// Owner, 2026-12-22: "os bonecos não estão recebendo o impacto das balas e o sangue não está espirrando".
const STEP = 1 / 60
const NINE = { caliber: 9, energy: 500, mass: 7.5, ammo: 'fmj' }
const FIFTY = { caliber: 12.7, energy: 2140, mass: 19.4, ammo: 'fmj' }
let target: MannequinTarget | null = null
let played: EffectRequest[] = []

const make = (): MannequinTarget => {
  played = []
  target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0], effects: { play: (request) => played.push(request), stop: () => undefined } })
  target.avatar.root.updateMatrixWorld(true)
  return target
}
/** A round flying to -z at `x`, `y`, met by the drawn skin as the world meets it. */
const shoot = (body: MannequinTarget, round: Partial<Hit>, y: number, x = 0): string => {
  body.avatar.root.updateMatrixWorld(true)
  const direction: Vec3 = [0, 0, -1]
  const met = body.body.surfaceRay!({ origin: [x, y, 3], direction, maxDistance: 10 })!
  expect(met).not.toBeNull()
  body.body.hit({ type: 'ballistic', point: met.point, part: met.part, direction, ...round })
  return met.part
}
const run = (body: MannequinTarget, seconds: number): void => {
  for (let t = 0; t < seconds; t += STEP) body.update(STEP)
}

describe('a mannequin that takes the rounds', () => {
  afterEach(() => target?.dispose())

  it('bleeds where the round goes in and where it comes out, along its way', () => {
    const body = make()
    shoot(body, NINE, 1.25)
    expect(played.map(({ effect }) => effect)).toEqual(['impact_flesh', 'impact_flesh'])
    expect(played[0]!.point[2]).toBeGreaterThan(played[1]!.point[2])
    for (const { normal } of played) expect(normal![2]).toBeCloseTo(1)
    expect(body.avatar.mannequin.holes.count).toBe(2)
  })

  it('a .50 AE throws more blood than a 9 mm', () => {
    const amount = (round: Partial<Hit>): number => {
      const body = make()
      shoot(body, round, 1.25)
      body.dispose()
      return played.reduce((sum, { scale }) => sum + scale!, 0)
    }
    const nine = amount(NINE)
    expect(amount(FIFTY)).toBeGreaterThan(nine * 1.4)
    target = null
  })

  it.each([
    ['the face', 1.62, 0, 'face'],
    ['the chest', 1.3, 0, 'chest'],
    ['the ribs', 1.2, 0.11, 'ribsL'],
    ['a thigh', 0.72, 0.09, 'thighL'],
  ])('a hit on %s is answered there', (_name, y, x, place) => {
    const body = make()
    shoot(body, { ...NINE, energy: 60 }, y, x)
    // a head hit fells it: its clips are not there yet, so it answers as any other
    expect(body.avatar.hurt?.place).toBe(place)
    const before = body.avatar.drawn.position.slice()
    run(body, 0.25)
    const moved = Math.max(...before.map((value, i) => Math.abs(value - body.avatar.drawn.position[i]!)))
    expect(moved).toBeGreaterThan(0.02)
  })

  it('takes several 9 mm in the trunk, fewer .50 AE', () => {
    const rounds = (round: Partial<Hit>): number => {
      const body = make()
      let count = 0
      while (body.health > 0 && count < 20) {
        // beside the spine: through it one round is enough
        shoot(body, round, 1.25, 0.05)
        count++
      }
      body.dispose()
      return count
    }
    const nine = rounds(NINE), fifty = rounds(FIFTY)
    target = null
    expect(nine).toBeGreaterThan(1)
    expect(fifty).toBeLessThan(nine)
  })
})
