import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src/models'

/** The box-magazine shotguns: what the hand moves is a part of its own, on the side the sources put it, and the ejection port is an opening. */
const build = (id: string) => {
  const model = buildWeaponModelById(THREE, id)!
  model.root.updateMatrixWorld(true)
  return model
}
const at = (object: THREE.Object3D): THREE.Vector3 => new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())

describe.each(['saiga_12', 'aa_12'])('%s', (id) => {
  it('has the magazine ahead of the trigger, its release between them', () => {
    const { parts } = build(id)
    expect(parts.magRelease?.name).toBe('mag-release')
    expect(at(parts.mag!).x).toBeGreaterThan(at(parts.magRelease!).x)
    expect(at(parts.magRelease!).x).toBeGreaterThan(at(parts.trigger!).x)
  })

  it('shows the inside of the receiver through the port once the bolt is back', () => {
    const { root, parts } = build(id)
    const port = parts.eject!.getWorldPosition(new THREE.Vector3())
    parts.bolt!.position.x -= parts.stroke!
    root.updateMatrixWorld(true)
    const ray = new THREE.Raycaster(new THREE.Vector3(port.x, port.y, 0.5), new THREE.Vector3(0, 0, -1))
    const hit = ray.intersectObject(root, true)[0]!
    expect(hit.point.z).toBeLessThan(port.z - 0.012)
    expect(((hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHex()).toBeLessThan(0x101010)
  })
})

describe('the sides', () => {
  it('saiga_12: the safety lever is on the right, the handle goes with the bolt', () => {
    const { parts } = build('saiga_12')
    expect(at(parts.safety!).z).toBeGreaterThan(0)
    expect(new THREE.Box3().setFromObject(parts.bolt!).max.z).toBeGreaterThan(at(parts.safety!).z)
  })

  it('aa_12: the handle on top is apart from the bolt, the selector on the left', () => {
    const { parts } = build('aa_12')
    expect(parts.boltHandle).not.toBe(parts.bolt)
    expect(at(parts.boltHandle!).y).toBeGreaterThan(at(parts.bolt!).y)
    expect(at(parts.safety!).z).toBeLessThan(0)
  })
})
