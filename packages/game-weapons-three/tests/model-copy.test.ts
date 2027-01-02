import { HANDGUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src/models'
import type { WeaponModel } from '../src/models'

/** Everything of a node that is drawn, moved or read, without who it is. */
const look = (object: THREE.Object3D): unknown => {
  const mesh = object as THREE.Mesh
  const material = mesh.material as THREE.MeshStandardMaterial | undefined
  return {
    type: object.type, name: object.name, visible: object.visible, order: object.renderOrder, layers: object.layers.mask, auto: object.matrixAutoUpdate,
    at: object.position.toArray(), turn: object.quaternion.toArray().map((value) => Math.round(value * 1e12) / 1e12 + 0), angles: object.rotation.toArray(), size: object.scale.toArray(), world: object.matrixWorld.toArray(),
    shadows: [object.castShadow, object.receiveShadow], data: Object.keys(object.userData).sort(), geometry: mesh.geometry?.uuid,
    material: material && [material.type, material.color.getHex(), material.roughness, material.metalness, material.emissive.getHex()],
    children: object.children.map(look),
  }
}
const nodesOf = ({ root }: WeaponModel): Set<object> => {
  const nodes = new Set<object>()
  root.traverse((object) => nodes.add(object))
  return nodes
}
/** The parts as text: a node by its place in the tree, so two models with the same parts read the same. */
const partsOf = (model: WeaponModel): string => {
  const place = new Map([...nodesOf(model)].map((node, index) => [node, index]))
  const read = (value: unknown): unknown => {
    if (typeof value === 'function') throw new Error('a function in the parts would go on moving the first gun')
    if (typeof value !== 'object' || value === null) return value
    if ((value as THREE.Object3D).isObject3D) return `node ${place.get(value) ?? 'of another gun'}`
    return Array.isArray(value) ? value.map(read) : Object.fromEntries(Object.entries(value).map(([key, each]) => [key, read(each)]))
  }
  return JSON.stringify(read(model.parts))
}

describe('a handgun copied from the first of its kind', () => {
  it.each(Object.keys(HANDGUNS))('%s: the same gun, with nothing of its own shared', (id) => {
    const first = buildWeaponModelById(THREE, id)!
    const before = JSON.stringify(look(first.root))
    const parts = partsOf(first)
    expect(parts).not.toContain('of another gun')
    // what is done to one does not reach the next
    first.root.traverse((object) => {
      object.position.x += 1
      object.visible = false
      object.userData['touched'] = true
    })
    for (const { material } of first.parts.glow) (material as THREE.MeshStandardMaterial).emissive.setHex(0xff0000)
    const second = buildWeaponModelById(THREE, id)!
    expect(JSON.stringify(look(second.root))).toBe(before)
    expect(partsOf(second)).toBe(parts)
    const own = nodesOf(first)
    for (const node of nodesOf(second)) expect(own.has(node)).toBe(false)
    first.parts.glow.forEach((mesh, index) => expect(second.parts.glow[index]!.material).not.toBe(mesh.material))
  })

  it('a finish and other sights are other guns', () => {
    const plain = JSON.stringify(look(buildWeaponModelById(THREE, 'glock_17')!.root))
    expect(JSON.stringify(look(buildWeaponModelById(THREE, 'glock_17', { sights: 'fiber' })!.root))).not.toBe(plain)
    expect(JSON.stringify(look(buildWeaponModelById(THREE, 'glock_17')!.root))).toBe(plain)
  })
})
