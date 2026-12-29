import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { handgunOf, WEAPONS } from '@adatechnology/game-weapons'
import type { CylinderContract } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { drawRevolver, revolverView } from '../src/fx/revolver-cylinder'
import { cartridgeDrawnOf, createCylinderChange, CYLINDER_SWAP, speedLoaderOf } from '../src/fx/sidearm-cylinder'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import type { ModelParts, WeaponModel } from '../src/models'
import { modelKit } from '../src/models/kit'
import { buildRevolver } from '../src/models/revolver'
import { posedWith } from './support/thumb-on-gun'

/** The way the cylinder turns, the latch's travel and the ejector's stroke come from the contract (spec 032, T3.2 and T3.3), in both cameras. */
const FRAME = 1 / 60
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)
const cameras = revolvers.flatMap((id) => [false, true].map((inView) => ({ id, inView })))

/** Seen from behind (+y up, +z right), a positive turn about +x is clockwise. */
const wayOf = (id: string): number => (handgunOf(id)!.cylinder!.turns === 'clockwise' ? 1 : -1)
const latchWayOf = (id: string): number => (handgunOf(id)!.cylinder!.latch === 'push' ? 1 : -1)
/** The chambers that are behind the barrel, at the top of the turned cylinder. */
const atBarrel = ({ chambers, cylinder }: ModelParts): number[] =>
  chambers!.flatMap((mark, index) => {
    const at = mark.position.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), cylinder!.rotation.x)
    return at.y > Math.hypot(at.y, at.z) * 0.99 ? [index] : []
  })
const gunOf = (id: string) => createBodyGuns().create({ THREE, weapon: id, side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })!

/** A revolver built with another contract than any gun of the catalogue has. */
const builtWith = (contract: Partial<CylinderContract>): WeaponModel => {
  const { group, parts } = buildRevolver(modelKit(THREE), { L: 241, B: 102, cal: '.357 Magnum', design: '686', cylinder: { ...handgunOf('sw_686')!.cylinder!, ...contract } })
  const root = new THREE.Group()
  root.add(group)
  return { id: 'sw_686', root, inner: group, parts }
}
const changeOf = (model: WeaponModel) => createCylinderChange({ THREE, model, side: 'R', cartridge: cartridgeDrawnOf('sw_686')! })!

describe('the cylinder turns the way its contract says', () => {
  it.each(revolvers)('%s in the first person: chamber i is at the barrel at step i, turning its way', (id) => {
    const { parts } = buildWeaponModelById(THREE, id)!
    const count = parts.chambers!.length
    for (let fired = 0; fired < count; fired++) {
      drawRevolver(parts, revolverView({ chambers: count, ammo: count - fired, cocked: false }), null, 0)
      expect(atBarrel(parts)).toEqual([fired])
      expect(parts.cylinder!.rotation.x).toBeCloseTo((wayOf(id) * fired * 2 * Math.PI) / count, 9)
    }
  })

  it.each(cameras)('$id on the body: chamber i is at the barrel at step i, turning its way (own eyes: $inView)', ({ id, inView }) => {
    const gun = gunOf(id)
    const { step } = posedWith(skeleton, gun, FRAME, inView)
    const { parts } = gun.tool
    const count = parts.chambers!.length
    for (let fired = 0; fired < count; fired++) {
      gun.tool.loadedRounds(count - fired)
      step()
      expect(atBarrel(parts)).toEqual([fired])
      expect(parts.cylinder!.rotation.x).toBeCloseTo((wayOf(id) * fired * 2 * Math.PI) / count, 9)
    }
  })

  it.each(revolvers)('%s: each round of the speed loader goes into its own chamber', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    const loader = speedLoaderOf(THREE, model, id)!
    loader.rounds.forEach((round, index) => {
      const chamber = model.parts.chambers![index]!.position
      // the loader is drawn outside the model's stretch: the same place round the ring, not the same size
      expect(Math.atan2(round.position.z, round.position.y)).toBeCloseTo(Math.atan2(chamber.z, chamber.y), 6)
    })
  })

  it.each(['clockwise', 'counterclockwise'] as const)('%s: each case let go of leaves from its own chamber', (turns) => {
    const model = builtWith({ turns })
    const change = changeOf(model)
    change.start()
    change.spent(model.parts.chambers!.length)
    change.update(0, CYLINDER_SWAP.pushed)
    const still = () => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
    change.lay(still(), still())
    model.root.updateMatrixWorld(true)
    model.parts.chambers!.forEach((mark, index) => {
      // after the drawn group and the loader, a case and a round per chamber
      const shell = model.root.children[2 + 2 * index]!
      const chamber = mark.getWorldPosition(new THREE.Vector3())
      expect([shell.visible, shell.position.y, shell.position.z]).toEqual([true, expect.closeTo(chamber.y, 6), expect.closeTo(chamber.z, 6)])
    })
  })
})

describe('the latch goes the way its contract says', () => {
  it.each(cameras)('$id: pushed or pulled in the reload (own eyes: $inView)', ({ id, inView }) => {
    const gun = gunOf(id)
    const { step } = posedWith(skeleton, gun, FRAME, inView)
    const latch = gun.tool.parts.latch!
    step()
    const rest = latch.position.x
    expect(gun.tool.act('reload')).toBe(true)
    let farthest = 0
    for (let time = 0; time < CYLINDER_SWAP.open && gun.tool.action; time += FRAME) {
      step()
      if (Math.abs(latch.position.x - rest) > Math.abs(farthest)) farthest = latch.position.x - rest
    }
    expect(Math.sign(farthest)).toBe(latchWayOf(id))
  })

  it.each(['push', 'pull'] as const)('%s: the part and the thumb on it go the same way', (latch) => {
    const change = changeOf(builtWith({ latch }))
    const travel = change.holds.latch_in.digit!.at.x - change.holds.latch.digit!.at.x
    expect(Math.sign(travel)).toBe(latch === 'push' ? 1 : -1)
  })
})

describe('the ejector brings out as much of the case as its contract says', () => {
  /** How far of the rear face of the cylinder the front of a case is with the rod pushed, metres: negative while it is still in its chamber. */
  const clearOf = (ejection: CylinderContract['ejection']): { readonly clear: number; readonly stroke: number } => {
    const model = builtWith({ ejection })
    const change = changeOf(model)
    change.start()
    change.update(0, CYLINDER_SWAP.pushed)
    const { cases, chambers, ejector } = model.parts
    const shell = cases![0] as THREE.Mesh<THREE.CylinderGeometry>
    const front = shell.position.x + ejector!.position.x + shell.geometry.parameters.height / 2
    return { clear: chambers![0]!.position.x - front, stroke: -ejector!.position.x }
  }

  it('full: the whole case is out', () => expect(clearOf('full').clear).toBeGreaterThan(0))

  it('partial: part of it stays in, at the stroke the guns are drawn with', () => {
    const { clear, stroke } = clearOf('partial')
    expect(clear).toBeLessThan(0)
    expect(stroke).toBeCloseTo(0.024, 9)
  })
})
