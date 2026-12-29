import { skeleton as pure } from '@adatechnology/game-characters'
import { createMannequinGunner, mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { drawRevolver, revolverView } from '../src/fx/revolver-cylinder'
import { CYLINDER_SWAP } from '../src/fx/sidearm-cylinder'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { chamberAngleOf } from '../src/models/cylinder-turn'
import type { ModelParts } from '../src/models'
import { posedWith } from './support/thumb-on-gun'
import { seenColour } from './support/seen-colour'

/** One state of the cylinder (spec 032, T3.1): the rounds of the weapon's ammunition, the same in the first person's gun and on the body. */
const FRAME = 1 / 60
const LEFT = 3
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)

const shown = (parts: ModelParts): boolean[] => parts.rounds!.map(({ visible }) => visible)
/** What the first person draws for `ammo`: which chambers hold a round, and how far the cylinder has turned, chambers. */
const firstPerson = (weapon: string, ammo: number): { loaded: boolean[]; chambers: number } => {
  const { parts } = buildWeaponModelById(THREE, weapon)!
  const chambers = parts.chambers!.length
  drawRevolver(parts, revolverView({ chambers, ammo, cocked: false }), null, 0)
  return { loaded: shown(parts), chambers }
}
/** How far the cylinder is turned, in chambers. */
const turned = (parts: ModelParts): number => (Math.abs(parts.cylinder!.rotation.x) * parts.chambers!.length) / (2 * Math.PI)
const make = (weapon: string, rounds?: number) => createBodyGuns().create({ THREE, weapon, side: 'R', hands: 2, holster: 'waist', pouch: 'waist', ...(rounds === undefined ? {} : { rounds }) })!

describe('the cylinder of a revolver on a body', () => {
  it('has revolvers to check', () => expect(revolvers.length).toBeGreaterThanOrEqual(6))

  it.each(revolvers)('%s taken up with 3 left shows 3, as in the first person', (weapon) => {
    const { loaded, chambers } = firstPerson(weapon, LEFT)
    const { parts } = make(weapon, LEFT).tool
    expect(shown(parts)).toEqual(loaded)
    expect(shown(parts).filter(Boolean)).toHaveLength(LEFT)
    expect(turned(parts)).toBeCloseTo(chambers - LEFT, 5)
  })

  it.each(revolvers.flatMap((id) => [false, true].map((inView) => ({ id, inView }))))('$id follows the ammunition through a shot, the holster and the draw (own eyes: $inView)', ({ id, inView }) => {
    const gun = make(id)
    const { step } = posedWith(skeleton, gun, FRAME, inView)
    const { tool } = gun
    const same = (ammo: number): void => {
      const { loaded, chambers } = firstPerson(id, ammo)
      expect(shown(tool.parts)).toEqual(loaded)
      expect(turned(tool.parts)).toBeCloseTo(chambers - ammo, 5)
    }
    tool.loadedRounds(LEFT)
    step()
    same(LEFT)
    tool.loadedRounds(LEFT - 1)
    step(1)
    for (let i = 0; i < 30; i++) step()
    same(LEFT - 1)
    for (const action of ['holster', 'draw'] as const) {
      expect(tool.act(action)).toBe(true)
      for (let i = 0; i < 300 && tool.action; i++) step()
      same(LEFT - 1)
    }
  })

  /** The chambers at the barrel (turn and place of each cancel out) and whether a head shows in it. */
  const barrel = (parts: ModelParts): boolean => {
    const at = parts.chambers!.findIndex((_, index) => Math.abs(Math.cos(chamberAngleOf(parts.chambers!.length, index, parts.cylinderWay!) + parts.cylinder!.rotation.x) - 1) < 1e-6)
    expect(at).toBeGreaterThanOrEqual(0)
    return parts.rounds![at]!.visible
  }

  it.each(revolvers.flatMap((id) => [false, true].map((inView) => ({ id, inView }))))('$id keeps the fired chamber at the barrel after the shot, until the hammer brings the next (own eyes: $inView)', ({ id, inView }) => {
    const gun = make(id)
    const { step } = posedWith(skeleton, gun, FRAME, inView)
    const { tool } = gun
    const chambers = tool.parts.chambers!.length
    step()
    expect(barrel(tool.parts)).toBe(true)
    for (let ammo = chambers - 1; ammo >= 0; ammo--) {
      tool.loadedRounds(ammo)
      step(1)
      for (let i = 0; i < 30; i++) step()
      expect(barrel(tool.parts), `${ammo} left`).toBe(false)
    }
    // the first person's gun says the same: empty hole under the hammer, a live round once it is cocked
    const first = buildWeaponModelById(THREE, id)!.parts
    drawRevolver(first, revolverView({ chambers, ammo: chambers - 1, cocked: false }), null, 0)
    expect(barrel(first)).toBe(false)
    drawRevolver(first, revolverView({ chambers, ammo: chambers - 1, cocked: true }), null, 0)
    expect(barrel(first)).toBe(true)
  })

  it.each(revolvers)('%s reloading with 3 left: the 3 stay until the rod, the rule filling it first', (id) => {
    const gun = make(id, LEFT)
    const { step } = posedWith(skeleton, gun, FRAME, false)
    const { tool } = gun
    const chambers = tool.parts.chambers!.length
    step()
    expect(tool.act('reload')).toBe(true)
    let time = 0
    while (tool.action) {
      // the rule is done before the hands are
      if (time > CYLINDER_SWAP.latch) tool.loadedRounds(chambers)
      step()
      time += FRAME
      if (time < CYLINDER_SWAP.pushed - FRAME) expect(shown(tool.parts).filter(Boolean)).toHaveLength(LEFT)
    }
    expect(shown(tool.parts).filter(Boolean)).toHaveLength(chambers)
  })

  it.each(revolvers)('a pair of %s, and a shield beside one: each shows its own', (id) => {
    const guns = createBodyGuns()
    const made: (GunnerGun & { readonly tool: { readonly parts: ModelParts } })[] = []
    const gunner = createMannequinGunner({
      THREE,
      guns: {
        create: (request) => {
          const gun = guns.create(request as Parameters<typeof guns.create>[0]) as unknown as (typeof made)[number]
          made.push(gun)
          return gun
        },
        show: () => undefined,
        finishesOf: guns.finishesOf,
        aim: () => 0,
      },
      player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', position: [0, 0, 0] }) as never,
      camera: new THREE.PerspectiveCamera(),
      side: 'R',
      settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    })
    const left = ([main, second]: readonly number[]): void => {
      const pair = made.slice(-2)
      expect(shown(pair[0]!.tool.parts).filter(Boolean)).toHaveLength(main!)
      expect(shown(pair[1]!.tool.parts).filter(Boolean)).toHaveLength(second!)
    }
    gunner.carry({ main: { weapon: id, rounds: LEFT, inHand: true }, second: { weapon: id, rounds: 1, inHand: false } })
    left([LEFT, 1])
    gunner.loadedRounds(2)
    gunner.loadedRounds(4, true)
    gunner.update(FRAME, false)
    left([2, 4])
    // the second hand's gun taken up beside it: the first keeps its own
    gunner.pair(id)
    expect(shown(made.at(-2)!.tool.parts).filter(Boolean)).toHaveLength(2)
    gunner.dispose()
  })
})

/** What is seen from behind (spec 032, T3.4): brass on the rim of a case head, the firing pin's mark in the middle of a fired one. */
describe('the head of a fired case', () => {
  const RIM = 0.0035
  /** The colour met looking ahead into chamber `index`, `off` metres from its middle. */
  const seenFromBehind = (parts: ModelParts, root: THREE.Object3D, index: number, off: number): number => {
    root.updateMatrixWorld(true)
    const at = parts.chambers![index]!.getWorldPosition(new THREE.Vector3())
    const ray = new THREE.Raycaster(new THREE.Vector3(at.x - 0.004, at.y + off, at.z), new THREE.Vector3(1, 0, 0), 0, 0.01)
    const hit = ray.intersectObject(parts.cylinder!, true).find(({ object }) => {
      for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false
      return true
    })
    expect(hit, `chamber ${index}`).toBeDefined()
    return seenColour(hit!)
  }

  it.each(revolvers)('%s: the fired one is blackened round its mark, a live one is brass round its cap', (weapon) => {
    const { root, parts } = buildWeaponModelById(THREE, weapon)!
    const chambers = parts.chambers!.length
    drawRevolver(parts, revolverView({ chambers, ammo: chambers - 1, cocked: false }), null, 0)
    const fired = parts.chambers!.findIndex((_, index) => !parts.rounds![index]!.visible)
    const live = (fired + 1) % chambers
    const brass = seenFromBehind(parts, root, live, RIM)
    expect(seenFromBehind(parts, root, live, 0), 'the cap').not.toBe(brass)
    // the rim is what the recoil shield leaves in view from behind
    const spent = seenFromBehind(parts, root, fired, RIM)
    expect(spent).not.toBe(brass)
    expect(seenFromBehind(parts, root, fired, 0)).not.toBe(spent)
  })

  /** The first thing met looking back into chamber `index` from ahead of the cylinder: how far in from its front face, and its colour. */
  const seenFromAhead = (parts: ModelParts, root: THREE.Object3D, index: number): { readonly deep: number; readonly colour: number } => {
    root.updateMatrixWorld(true)
    const rear = parts.chambers![index]!.getWorldPosition(new THREE.Vector3())
    const front = new THREE.Box3().setFromObject(parts.cylinder!.children.find(({ name }) => name === 'bore')!).max.x
    const ray = new THREE.Raycaster(new THREE.Vector3(front + 0.01, rear.y, rear.z), new THREE.Vector3(-1, 0, 0), 0, 0.08)
    const hit = ray.intersectObject(parts.cylinder!, true).find(({ object }) => {
      for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false
      return true
    })!
    return { deep: front - hit.point.x, colour: seenColour(hit) }
  }

  it.each(revolvers)('%s: a chamber is a hole, with the bullet of its cartridge in it until it is fired', (weapon) => {
    const { root, parts } = buildWeaponModelById(THREE, weapon)!
    const chambers = parts.chambers!.length
    drawRevolver(parts, revolverView({ chambers, ammo: chambers - 1, cocked: false }), null, 0)
    const fired = parts.chambers!.findIndex((_, index) => !parts.rounds![index]!.visible)
    // the top chamber is behind the barrel: the ray starts ahead of the cylinder, not of the gun
    const live = seenFromAhead(parts, root, (fired + 1) % chambers), empty = seenFromAhead(parts, root, fired)
    expect(live.deep, 'metres the bullet is recessed').toBeGreaterThan(0.001)
    expect(live.colour, 'the jacket').toBeGreaterThan(0x404040)
    expect(empty.deep, 'metres down an empty chamber').toBeGreaterThan(0.009)
    expect(empty.colour, 'dark at the bottom').toBeLessThan(0x101010)
  })
})
