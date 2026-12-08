import { itemModels } from '@adatechnology/game-items-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildItemWeaponModel, buildModeledProp, buildTripodMountedProp, buildWeaponModel, createWeaponProps, defaultWeaponProps, itemModelOfWeapon, registerWeaponItemModel } from '../src'

const box = (object: THREE.Object3D): number[] => new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).toArray()

describe('weapon props by instance', () => {
  it('a set with the shipped overrides draws exactly what the global functions draw', () => {
    const made = createWeaponProps()
    for (const id of ['knife', 'crossbow', 'wrench', 'extinguisher', 'baseball_bat', 'axe']) {
      expect(made.itemModelOf(id, itemModels)).toBe(itemModelOfWeapon(id, itemModels))
      expect(box(made.buildItemModel(THREE, { id }, itemModels)!)).toEqual(box(buildItemWeaponModel(THREE, { id }, itemModels)!))
    }
    expect(box(made.buildModel(THREE, { id: 'knife', category: 'melee_blade', mass: 0.3 }, itemModels))).toEqual(box(buildWeaponModel(THREE, { id: 'knife', category: 'melee_blade', mass: 0.3 }, itemModels)))
  })

  it('two sets with different packs, patches and removals do not leak into each other or into the global functions', () => {
    const first = createWeaponProps({ packs: [{ axe: { item: 'hammer' }, baseball_bat: null }], patch: { knife: { turn: 1 } }, remove: ['wrench'] })
    const second = createWeaponProps()
    expect(first.itemModelOf('axe', itemModels)).toBe('hammer')
    expect(second.itemModelOf('axe', itemModels)).toBe('axe')
    expect(first.itemModelOf('baseball_bat', itemModels)).toBeUndefined()
    expect(second.itemModelOf('baseball_bat', itemModels)).toBe('baseball_bat')
    expect(first.get('knife')).toEqual({ flip: true, edge: [0, 0, -1], turn: 1 })
    expect(second.get('knife')).toEqual({ flip: true, edge: [0, 0, -1] })
    expect(first.itemModelOf('wrench', itemModels)).toBeUndefined()
    expect(second.itemModelOf('wrench', itemModels)).toBe('adjustable_wrench')
    expect(itemModelOfWeapon('axe', itemModels)).toBe('axe')
    // an id with no shipped entry (the sickle now ships its edge)
    first.register('registered_only', { turn: 2 })
    expect(second.get('registered_only')).toBeUndefined()
    expect(defaultWeaponProps().get('registered_only')).toBeUndefined()
    registerWeaponItemModel('compat_only', { turn: 3 })
    expect(first.get('compat_only')).toBeUndefined()
    expect(createWeaponProps().get('compat_only')).toBeUndefined()
  })
})

describe('weapon props by instance: the modeled props', () => {
  it('buildModeledProp and the tripod prop read the props they are given, not the global set', () => {
    const without = createWeaponProps({ packs: [{ baseball_bat: null }] })
    const withShipped = createWeaponProps()
    expect(buildModeledProp(THREE, { id: 'baseball_bat' }, 'bat', undefined, itemModels, without)).toBeUndefined()
    expect(buildModeledProp(THREE, { id: 'baseball_bat' }, 'bat', undefined, itemModels, withShipped)).toBeDefined()
    expect(buildModeledProp(THREE, { id: 'baseball_bat' }, 'bat', undefined, itemModels)).toBeDefined()
    expect(buildTripodMountedProp(THREE, { id: 'baseball_bat' }, 'bat', itemModels, without)).toBeUndefined()
    expect(buildTripodMountedProp(THREE, { id: 'baseball_bat' }, 'bat', itemModels, withShipped)).toBeDefined()
  })
})
