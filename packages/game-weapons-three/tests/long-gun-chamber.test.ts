import { LONG_GUNS, longGunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src'
import { createLongGunHandling } from '../src/fx/long-gun-handling'
import { createLongGunActions } from '../src/fx/long-gun-actions'

const DIMS = { caseDiameter: 20.2, caseLength: 70, overallLength: 70, projectileDiameter: 18 }
const STROKE = 0.075

const gun = (weapon: string) => {
  const model = buildWeaponModelById(THREE, weapon, { apart: true })!
  const actions = createLongGunActions({ THREE, model, side: 'R', cartridge: { dims: DIMS, shape: 'shell' }, perRound: 1 })
  return { model, actions }
}
/** What is hit first from the port's side, straight across at `x` of the chamber's height. */
const seenAt = (model: ReturnType<typeof gun>['model'], behindChamber: number): THREE.Object3D => {
  model.root.updateMatrixWorld(true)
  const at = model.parts.chamber!.getWorldPosition(new THREE.Vector3())
  at.x -= behindChamber
  const ray = new THREE.Raycaster(at.clone().add(new THREE.Vector3(0, 0, 0.2)), new THREE.Vector3(0, 0, -1))
  const shown = ray.intersectObject(model.root, true).filter(({ object }) => {
    for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false
    return true
  })
  return shown[0]!.object
}
const within = (object: THREE.Object3D, name: string): boolean => {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (node.name === name) return true
  return false
}

describe.each(Object.keys(LONG_GUNS))('the chamber of the %s is seen through its ejection port', (weapon) => {
  it('is shut by the bolt at rest', () => {
    const { model, actions } = gun(weapon)
    actions.hand(0, 0)
    expect(seenAt(model, 0.02).parent).toBe(model.parts.bolt)
  })

  it('shows the brass with the forend drawn back to look, and nothing with the chamber empty', () => {
    const { model, actions } = gun(weapon)
    const open = longGunOf(weapon)!.check.open * STROKE
    actions.hand(open, open)
    const hit = seenAt(model, open - 0.006)
    expect(within(hit, 'chambered-round')).toBe(true)
    actions.hand(open, 0)
    const empty = seenAt(model, open - 0.006)
    expect(within(empty, 'chambered-round')).toBe(false)
    expect(empty.parent).not.toBe(model.parts.bolt)
  })

  it('draws the spent case out on the way back after a shot', () => {
    const { model, actions } = gun(weapon)
    actions.fired(1)
    actions.update(0.27)
    expect(model.root.getObjectByName('chambered-case')!.visible).toBe(true)
    actions.update(0.3)
    expect(model.root.getObjectByName('chambered-case')!.visible).toBe(false)
  })

  it('shows the round being racked out by hand until the port throws it', () => {
    const handling = createLongGunHandling(longGunOf(weapon)!)
    handling.start('rack')
    const seen: number[] = []
    for (let i = 0; i < 100; i++) {
      handling.update(0.01)
      seen.push(handling.seen)
      if (handling.throws) break
    }
    expect(Math.max(...seen)).toBeGreaterThan(0.5)
    handling.update(0.01)
    expect(handling.seen).toBe(0)
  })

  it('pushes the safety to safe and back', () => {
    const { model, actions } = gun(weapon)
    const { part, fire, safe } = model.parts.safetyButton!
    actions.hand(0, 0, 0)
    expect(part.position.distanceTo(new THREE.Vector3(...fire))).toBeLessThan(1e-6)
    actions.hand(0, 0, 1)
    expect(part.position.distanceTo(new THREE.Vector3(...safe))).toBeLessThan(1e-6)
    expect(new THREE.Vector3(...fire).distanceTo(new THREE.Vector3(...safe))).toBeGreaterThan(0.002)
  })
})
