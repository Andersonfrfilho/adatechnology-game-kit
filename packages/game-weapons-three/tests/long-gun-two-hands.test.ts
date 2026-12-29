import { createMannequinGunner, handsUseOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { createWoundCapabilities } from '@adatechnology/game-characters'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { createBodyShields } from '../src/fx/body-shields'
import { scene } from './support/npc-gun-scene'
import { openRangeRoom } from './support/range-in-room'
import { played } from './support/range-played'

// A calibre 12 takes both hands (owner: never a shot, a reload, a racking or a blow with one): who has a hand or an arm that cannot serve does not use it, player or NPC.
const PUMPS = Object.keys(LONG_GUNS)
const HURT = ['hand_left_grave', 'hand_right_grave'] as const

/** The player's body with `weapon` out, its hands read from its wounds. */
const player = (weapon: string, shield = '') => {
  const guns = createBodyGuns()
  const shields = createBodyShields((() => ({ root: new THREE.Object3D(), remove: () => undefined })) as never)
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, speed: 0, cameraMode: 'third' }) as never,
    camera: new THREE.PerspectiveCamera(),
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, shield },
    shields: shields as never,
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon)
  const wounds = createWoundCapabilities()
  gunner.hands = handsUseOf(wounds.capabilities)
  const run = (seconds: number, speed = 0): void => {
    for (let i = 0; i < seconds * 60; i++) {
      wounds.step(1 / 60)
      gunner.update(1 / 60, false)
      gunner.avatar.update(1 / 60, { speed, running: false, crouch: false, down: false, pitch: 0 })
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

// (owner: never a shot with one hand — a shield takes a hand, and a body that crawls drags the gun in one)
const shieldOnFloor = () => ({ root: new THREE.Object3D(), grasp: { at: [0, 0, 0] as const, half: [0.5, 0.3] as const }, remove: () => undefined }) as never

describe.each(PUMPS)('%s and a shield', (weapon) => {
  it('does not take a shield up, from the floor, with it', () => {
    const { gunner } = player(weapon)
    expect(gunner.takeShield(shieldOnFloor())).toBe('two_hands')
  }, 60_000)

  it('is not drawn with a shield on the arm', () => {
    const { gunner, run } = player('glock_17', 'ballistic_shield')
    gunner.carry({ main: { weapon: 'glock_17', inHand: true }, third: { weapon, inHand: false } })
    run(2)
    expect(gunner.shield).not.toBeNull()
    expect(gunner.toggle('third')).toBe(false)
  }, 60_000)
})

describe('crawling with a 12', () => {
  it('carries it in one hand, and racks, reloads and checks only once it lies still', () => {
    const { gunner, run } = player('remington_870')
    gunner.lying = true
    run(4)
    run(1.5, 0.5)
    expect(gunner.avatar.kneeling).toBe('crawl')
    expect(gunner.gun!.tool.alone).toBe(true)
    for (const action of ['rack', 'reload', 'reload_empty', 'check'] as const) expect(gunner.act(action, 3), action).toBe(false)
    run(2)
    expect(gunner.avatar.kneeling).toBe('lain')
    expect(gunner.gun!.tool.alone).toBe(false)
    expect(gunner.act('rack')).toBe(true)
    expect(gunner.rooted, 'still until it is done').toBe(true)
  }, 60_000)
})

describe('in the range, a crawl and the panel', () => {
  let close: (() => void) | null = null
  afterEach(() => {
    close?.()
    close = null
    document.querySelectorAll('canvas').forEach((each) => each.remove())
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, value: null })
  })
  const opened = async (weapon: string) => {
    const made = await openRangeRoom({ weapon })
    close = made.close
    return made
  }
  it.each(HURT)('with %s the 12 picked on the panel is refused: it never goes to the hand and nothing falls', async (which) => {
    const { room, bench, run, loose } = await opened('beretta_92fs')
    bench.set('wound_player', which)
    run(1.5)
    const fallen = loose().length
    room.setTool('remington_870')
    run(1)
    expect(room.tool?.def.id).not.toBe('remington_870')
    expect(loose()).toHaveLength(fallen)
    expect(document.body.textContent).toContain('A calibre 12 pede as duas mãos')
    expect(document.body.textContent, 'it was never in the hand').not.toContain('e caiu')
  }, 180_000)

  it('does not fire while the body crawls, and does once it lies still', async () => {
    const { room, run, dom } = await opened('remington_870')
    document.body.appendChild(dom)
    const full = room.tool!.ammo
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, value: dom })
    document.dispatchEvent(new Event('pointerlockchange'))
    const click = (): void => {
      dom.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }))
      run(0.1)
      window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }))
    }
    for (let i = 0; i < 2; i++) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', bubbles: true, cancelable: true }))
    run(4)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
    run(1.5)
    click()
    run(1)
    expect(room.tool!.ammo, 'crawling').toBe(full)
    expect(document.body.textContent).toContain('pare de rastejar')
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }))
    run(3)
    click()
    run(1)
    expect(room.tool!.ammo, 'lying still').toBeLessThan(full)
    expect(room.tool?.def.id).toBe('remington_870')
  }, 180_000)
})

describe('in the range, with the shield', () => {
  const said = (): string => document.querySelector('.cym-say')!.textContent!

  it('with the 12 in hand the shield is not put, and the panel says why', () => {
    const { set, run, scene, panel, detach } = played('remington_870', 'male', 'third')
    run(1)
    set('shield', true)
    expect(said()).toContain('não vai com o escudo')
    run(2)
    expect(scene.getObjectByName('ballistic_shield')).toBeUndefined()
    expect(panel.shield).toBe(false)
    detach()
  }, 120_000)

  it('with a shield on the arm the 12 picked does not come to the hand', () => {
    const { set, run, scene, tell, made, detach } = played('glock_17', 'male', 'third')
    run(1)
    set('shield', true)
    run(2)
    expect(scene.getObjectByName('ballistic_shield')!.position.y).toBeGreaterThan(0.8)
    tell({ type: 'tool', weapon: 'remington_870' })
    expect(said()).toContain('não vai com o escudo')
    run(1)
    expect(made.map(({ weapon }) => weapon)).not.toContain('remington_870')
    expect(scene.getObjectByName('ballistic_shield')!.position.y).toBeGreaterThan(0.8)
    detach()
  }, 120_000)
})
