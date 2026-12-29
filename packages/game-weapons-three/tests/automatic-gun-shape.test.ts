import { AUTOMATIC_GUNS, WEAPONS } from '@adatechnology/game-weapons'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, rigStock } from '../src'
import { MODEL_ENTRIES } from '../src/models'
import { boreOf } from '../src/models/muzzle-bore'
import { strayParts } from './support/connected-parts'

/** Automatic rifles and machine guns not yet redrawn with the moving pieces of their contracts (spec 034): the list only shrinks. */
const NOT_REDRAWN: ReadonlySet<string> = new Set([
  'colt_m16a2', 'hk416', 'taurus_t4', 'imbel_ia2', 'hk_g36', 'hk_g36k', 'hk_g36c', 'steyr_aug_a1', 'famas', 'iwi_tavor', 'l85a2', 'fn_scar_l', 'ak_47', 'akm', 'ak_74', 'aks_74u', 'ak_12', 'rpk',
  'fn_fal', 'fn_parafal', 'hk_g3a3', 'fn_scar_h', 'browning_m2', 'm134',
])
const redrawn = Object.keys(AUTOMATIC_GUNS).filter((id) => !NOT_REDRAWN.has(id))
const METRE = 0.001
const shown = (object: THREE.Object3D | null): boolean => !object || (object.visible && shown(object.parent))
const boxOf = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object)
const middleOf = (object: THREE.Object3D): THREE.Vector3 => boxOf(object).getCenter(new THREE.Vector3())

it('every gun left to redraw has a contract', () => {
  expect([...NOT_REDRAWN].filter((id) => !AUTOMATIC_GUNS[id])).toEqual([])
  expect(redrawn.length).toBeGreaterThan(0)
})

describe.each(redrawn)('the shape of the %s', (id) => {
  const contract = AUTOMATIC_GUNS[id]!
  const def = WEAPONS.find((weapon) => weapon.id === id)!
  const make = () => {
    const model = buildWeaponModelById(THREE, id, { apart: true })!
    model.root.updateMatrixWorld(true)
    return model
  }

  it('has nothing in the air and no coincident faces', () => {
    const model = buildWeaponModelById(THREE, id)!
    expect(strayParts(model.root)).toEqual([])
    const hits = coincidentFacesOf(model.root as never, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits, describeCoincidentFaces(hits, 6)).toEqual([])
  })

  it('has the length of the weapon, stock out and in, and nothing in the air with it in', () => {
    const model = make()
    const size = (): number => boxOf(model.root).getSize(new THREE.Vector3()).x
    expect(Math.abs(size() - def.dimensions!.length)).toBeLessThan(2 * METRE)
    expect(Math.abs(model.inner.scale.x - 1)).toBeLessThan(0.01)
    if (def.dimensions!.lengthCollapsed === undefined) return
    rigStock(THREE, model, def)
    model.parts.stock!.position.x += model.parts.stockMove!.travel
    model.root.updateMatrixWorld(true)
    expect(Math.abs(size() - def.dimensions!.lengthCollapsed)).toBeLessThan(3 * METRE)
    expect(strayParts(model.root)).toEqual([])
  })

  it('has a mouth bored to the calibre and an open port with the bolt behind it', () => {
    const model = make()
    const { muzzle, eject, bore } = model.parts
    const mark = muzzle!.getWorldPosition(new THREE.Vector3()), ray = new THREE.Raycaster()
    expect(bore).toBeCloseTo(Math.min(boreOf(MODEL_ENTRIES[id]!.caliber), model.parts.frames!.barrelRadius - 0.0013), 5)
    for (const [up, right] of [[0, 0], [bore! * 0.8, 0], [-bore! * 0.8, 0], [0, bore! * 0.8], [0, -bore! * 0.8]] as const) {
      ray.set(new THREE.Vector3(mark.x + 0.5, mark.y + up, mark.z + right), new THREE.Vector3(-1, 0, 0))
      const hit = ray.intersectObject(model.root, true).find(({ object }) => shown(object))
      if (hit) expect(mark.x - hit.point.x).toBeGreaterThan(0.022)
    }
    // a side no source was read for yet is the one the model draws
    const ejects = contract.ejects ?? model.parts.ejectSide ?? 'right'
    expect(['right', 'left', 'down']).toContain(ejects)
    const out = ejects === 'down' ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, ejects === 'left' ? -1 : 1)
    const { portCover, portCoverOpen } = model.parts
    const struck = (): boolean => {
      ray.set(eject!.getWorldPosition(new THREE.Vector3()).addScaledVector(out, 0.3), out.clone().negate())
      let node: THREE.Object3D | null = ray.intersectObject(model.root, true).find(({ object }) => shown(object))!.object
      while (node && node !== model.parts.bolt) node = node.parent
      return node === model.parts.bolt
    }
    if (portCover) {
      expect(struck(), 'the cover shuts the port at rest').toBe(false)
      portCover.rotation.x = portCoverOpen!
      model.root.updateMatrixWorld(true)
    }
    expect(struck(), 'the bolt behind the open port').toBe(true)
  })

  it('has the pieces of its contract, each on its own pivot and on its own side', () => {
    if (contract.feed !== 'magazine') return
    const { parts, inner } = make()
    const button = contract.release?.kind === 'button' ? parts.magReleaseButton : parts.magRelease
    const moving = [parts.mag, parts.trigger, parts.bolt, parts.boltHandle, parts.selector, button, ...(contract.closes === 'catch' ? [parts.boltCatch] : [])]
    for (const part of moving) expect(part).toBeTruthy()
    expect(new Set(moving).size).toBe(moving.length)
    expect(parts.magDrop).toBeGreaterThan(0)
    expect(parts.stroke).toBeGreaterThan(0.03)
    expect(parts.boltHandlePull!.travel).toBeGreaterThan(0.03)
    const z = (part: THREE.Object3D): number => middleOf(part).z
    const { side } = contract.charging!
    if (side === 'rear') expect(middleOf(parts.boltHandle!).x, 'behind the receiver').toBeLessThan(middleOf(parts.trigger!).x)
    else if (side !== 'top') expect(Math.sign(z(parts.boltHandle!))).toBe(side === 'right' ? 1 : -1)
    if (contract.release!.place === 'left' || contract.release!.place === 'right') expect(Math.sign(z(button!))).toBe(contract.release!.place === 'right' ? 1 : -1)
    if (contract.selector!.place === 'left' || contract.selector!.place === 'right') expect(Math.sign(z(parts.selector!))).toBe(contract.selector!.place === 'right' ? 1 : -1)
    // the lever goes round one way: from the first position it passes by the second on its way to the last
    const { positions } = contract.selector!
    const tails = positions.map((_, at) => {
      parts.selector!.rotation.z = (at - positions.indexOf('semi')) * parts.selectorStep!
      inner.updateMatrixWorld(true)
      return middleOf(parts.selector!)
    })
    expect(tails[0]!.distanceTo(tails[2]!)).toBeGreaterThan(tails[0]!.distanceTo(tails[1]!))
    for (const tail of tails.slice(1)) expect(tail.y, 'the thumb pushes it down off safe').toBeLessThan(tails[0]!.y + METRE)
  })

  it('draws the handle back without a hole in the gun or a piece in the air', () => {
    const model = make()
    if (contract.feed !== 'magazine') return
    model.parts.boltHandle!.position.x -= model.parts.boltHandlePull!.travel
    model.parts.bolt!.position.x -= model.parts.stroke!
    model.root.updateMatrixWorld(true)
    expect(strayParts(model.root)).toEqual([])
  })
})
