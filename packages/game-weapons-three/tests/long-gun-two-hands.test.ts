import { createMannequinGunner, handsUseOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { createWoundCapabilities } from '@adatechnology/game-characters'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { scene } from './support/npc-gun-scene'
import { openRangeRoom } from './support/range-in-room'

// A calibre 12 takes both hands (owner: never a shot, a reload, a racking or a blow with one): who has a hand or an arm that cannot serve does not use it, player or NPC.
const PUMPS = Object.keys(LONG_GUNS)
const HURT = ['hand_left_grave', 'hand_right_grave'] as const

/** The player's body with `weapon` out, its hands read from its wounds. */
const player = (weapon: string) => {
  const guns = createBodyGuns()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, speed: 0, cameraMode: 'third' }) as never,
    camera: new THREE.PerspectiveCamera(),
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  const wounds = createWoundCapabilities()
  gunner.hands = handsUseOf(wounds.capabilities)
  const run = (seconds: number): void => {
    for (let i = 0; i < seconds * 60; i++) {
      wounds.step(1 / 60)
      gunner.update(1 / 60, false)
      gunner.avatar.update(1 / 60, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    }
  }
  run(1)
  return { gunner, wounds, run }
}
const hurt = (wounds: ReturnType<typeof createWoundCapabilities>, which: (typeof HURT)[number]): void => wounds.wound(which === 'hand_left_grave' ? 'handL' : 'handR', 0.9)

it('the four pumps of the kit are the guns with the contract', () => expect(PUMPS).toEqual(['remington_870', 'mossberg_500', 'mossberg_590', 'cbc_pump_military_3_0']))

describe.each(PUMPS)('%s', (weapon) => {
  it.each(HURT)('the player with %s does not rack, strike, draw, take it back or pick it up', (which) => {
    const { gunner, wounds, run } = player(weapon)
    hurt(wounds, which)
    run(0.2)
    expect(gunner.act('rack')).toBe(false)
    expect(gunner.act('reload', 3)).toBe(false)
    expect(gunner.whip(null)).toBe(false)
    wounds.reset()
    run(0.2)
    expect(gunner.toggle('main')).toBe(true)
    run(4)
    hurt(wounds, which)
    run(0.2)
    expect(gunner.toggle('main')).toBe(false)
    gunner.lose(true)
    const floor = new THREE.Object3D()
    expect(gunner.wrested(floor, 0.4)).toBe(false)
    expect(gunner.pickUp(floor)).toBe(false)
  }, 60_000)

  it.each(HURT)('an NPC with %s does not take it up, and lets go of the one it has', (which) => {
    const { gunner, target, disarmer, run, loose } = scene('glock_17', 'male')
    gunner.act('holster')
    run(150)
    target.wounds.set(which)
    expect(disarmer.arm(target, weapon)).toBe(false)
    target.wounds.set('none')
    run(60)
    expect(disarmer.arm(target, weapon)).toBe(true)
    run(120)
    expect(loose()).toBeNull()
    target.wounds.set(which)
    run(30)
    expect(disarmer.gun).toBeNull()
    expect(loose()).not.toBeNull()
  }, 60_000)
})

describe('in the range', () => {
  let close: (() => void) | null = null
  afterEach(() => {
    close?.()
    close = null
  })

  it.each(HURT)('with %s the 12 falls from the hands of the player, and the panel says why', async (which) => {
    const { bench, run, loose, close: end } = await openRangeRoom({ weapon: 'remington_870' })
    close = end
    bench.set('wound_player', which)
    run(1.5)
    expect(loose()).toHaveLength(1)
    expect(document.body.textContent).toContain('A calibre 12 pede as duas mãos')
  }, 120_000)

  it('a pistol stays in the good hand', async () => {
    const { bench, run, loose, close: end } = await openRangeRoom({ weapon: 'glock_17' })
    close = end
    bench.set('wound_player', 'hand_left_grave')
    run(1.5)
    expect(loose()).toHaveLength(0)
  }, 120_000)
})
