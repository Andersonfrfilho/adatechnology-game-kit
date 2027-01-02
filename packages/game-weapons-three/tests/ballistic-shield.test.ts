import { shotExtras } from '@adatechnology/game-contracts'
import type { Shot, Vec3 } from '@adatechnology/game-contracts'
import { createDestruction } from '@adatechnology/game-destruction'
import { SHIELDS, createArsenal, shieldWidth } from '@adatechnology/game-weapons'
import type { ShieldId } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildShieldModel, shieldSpec } from '../src'
import { REVOLVERS } from './support/revolvers'

/** A gun of each round, fired square at the panel, at the view port and at a wing from 5 m. What is stopped comes from the round against the layers. */
const STOPPED = ['beretta_92fs', 'colt_m1911', 'desert_eagle_mark_xix', 'fn_five_seven', ...REVOLVERS]
const PIERCES = ['colt_m4a1', 'ak_47', 'm24_sws'] as const
const arsenal = createArsenal({ rules: { faults: false } })
const ids = Object.keys(SHIELDS) as ShieldId[]

const shotOf = (weapon: string): Shot => {
  const tool = arsenal.create(weapon, { seed: 1 })
  tool.setSafety(false)
  for (let i = 0; i < 40; i++) {
    const pulled = tool.trigger([0, 0, 0], [-1, 0, 0], 0.05, true)
    const [shot] = (tool.followPull() ?? pulled).shots
    if (shot) return shot
  }
  throw new Error(`${weapon} did not fire`)
}

describe.each(ids)('%s', (id) => {
  const shield = SHIELDS[id]
  const at: Record<string, [number, number]> = {
    panel: [-0.05, 0.05],
    view_port: [shield.size.height / 2 - shield.viewPort.below - shield.viewPort.height / 2, 0.02],
    wing_left: [0, -(shield.size.middle / 2 + shield.size.wing / 2)],
    wing_right: [0, shield.size.middle / 2 + shield.size.wing / 2],
  }
  const shoot = (weapon: string, [y, z]: [number, number]): { part: string | undefined; penetrated: boolean }[] => {
    const world = createDestruction({ seed: 1 })
    world.add(shieldSpec(id))
    const shot = shotOf(weapon)
    return world.shoot([5, y, z] as Vec3, [-1, 0, 0], shot.energyAt(5), shot.caliber, 'test', shotExtras(shot, 5)).map(({ part, penetrated }) => ({ part, penetrated }))
  }

  it.each(STOPPED)('stops %s in the panel, the wings and the view port', (weapon) => {
    for (const [part, place] of Object.entries(at)) expect(shoot(weapon, place), part).toEqual([{ part, penetrated: false }])
  })

  it.each(PIERCES)('is gone through by %s', (weapon) => {
    for (const [part, place] of Object.entries(at)) expect(shoot(weapon, place)[0], part).toEqual({ part, penetrated: true })
  })

  it('is stopped by the same layers after some hits near each other, and stays in one piece', () => {
    const world = createDestruction({ seed: 1 })
    const object = world.add(shieldSpec(id))
    const shot = shotOf('beretta_92fs')
    for (let i = 0; i < 12; i++) expect(world.shoot([5, -0.1 + i * 0.03, 0.06 - (i % 3) * 0.05], [-1, 0, 0], shot.energyAt(5), shot.caliber, 'test', shotExtras(shot, 5))[0]!.penetrated).toBe(false)
    expect(world.state(object)!.groups.length).toBe(1)
  })

  it('weighs what its layers do, with a little for the grip and the edging', () => {
    const world = createDestruction({ seed: 1 })
    const object = world.add(shieldSpec(id))
    const kg = world.state(object)!.parts.reduce((sum, part) => sum + (part as { mass?: number }).mass!, 0)
    expect(kg).toBeGreaterThan(shield.massKg * 0.85)
    expect(kg).toBeLessThan(shield.massKg * 1.1)
  })

  it('is drawn where its parts are, and as wide as it says', () => {
    const root = buildShieldModel(THREE, id)
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    expect(box.max.z - box.min.z).toBeGreaterThan(shieldWidth(shield))
    expect(box.max.z - box.min.z).toBeLessThan(shieldWidth(shield) + 0.03)
    for (const part of shieldSpec(id).parts) {
      const drawn = new THREE.Box3()
      root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.isMesh && mesh.userData.destructionPart === part.id && !(mesh.name.endsWith(':edge') && part.id !== 'grip') && !mesh.name.endsWith(':metal')) drawn.expandByObject(mesh, true)
      })
      const size = (part.shape as { size: Vec3 }).size
      const block = new THREE.Mesh(new THREE.BoxGeometry(...size))
      block.position.set(...part.position)
      block.rotation.set(...((part.rotation ?? [0, 0, 0]) as [number, number, number]))
      const solid = new THREE.Box3().setFromObject(block, true)
      for (const axis of ['x', 'y', 'z'] as const) {
        expect(Math.abs(drawn.min[axis] - solid.min[axis]), `${part.id} ${axis} min`).toBeLessThan(0.007)
        expect(Math.abs(drawn.max[axis] - solid.max[axis]), `${part.id} ${axis} max`).toBeLessThan(0.007)
      }
    }
  })

  it('keeps most pieces of a hand grenade at 2.5 m from what stands behind it', () => {
    const grenade = arsenal.explosives.get('m67')!
    /** Holes in a thin sheet as big as the middle of the shield, 30 cm behind it, over some grenades. */
    const holes = (isBehind: boolean): number => {
      let sum = 0
      for (let seed = 1; seed <= 24; seed++) {
        const world = createDestruction({ seed })
        if (isBehind) world.add(shieldSpec(id))
        const sheet = world.add({ parts: [{ id: 'sheet', material: 'steel', shape: { kind: 'box', size: [0.001, shield.size.height * 0.8, shield.size.middle] }, position: [0, 0, 0], thickness: 0.001, anchored: true }] }, { position: [-0.3, 0, 0] })
        world.explode([2.5, 0, 0], grenade.energy, 15, 'test', { charge: { tnt: grenade.tnt!, casing: grenade.casing! } })
        sum += world.part(sheet, 'sheet')?.holes.length ?? 0
      }
      return sum
    }
    const open = holes(false), behind = holes(true)
    expect(open).toBeGreaterThan(10)
    expect(behind).toBeLessThan(open * 0.35)
  })
})
