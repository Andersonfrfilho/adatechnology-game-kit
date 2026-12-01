import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'

import { buildWeaponModelById } from '../src/models'
import { createWornPackRig } from '../src/fx/worn-pack-rig'

// The hose of the M2's tanks runs from the pack on the back to the wand in the hands and hangs again every frame as the hand moves: one geometry, rewritten in place. Building a new tube
// (a catenary of 80 bisection steps and a TubeGeometry) and freeing the last one every frame was garbage on every frame the flamethrower is held (review of #705, 2026-12-01).

describe('the hose of a worn pack hangs again every frame on the same geometry', () => {
  it('m2_flamethrower: sixty frames of a moving body make and free no geometry, and the hose ends at the port and at the wand', () => {
    const scene = new THREE.Scene()
    const held = buildWeaponModelById(THREE, 'm2_flamethrower', { worn: 'separate' })
    const pack = held?.parts.worn
    expect(pack).toBeTruthy()
    if (!pack) return
    scene.add(held.root)
    const rig = createWornPackRig(THREE, scene, pack)
    const hose = scene.getObjectByName('cord') as THREE.Mesh
    rig.update({ position: [0, 1.4, 0], quaternion: [0, 0, 0, 1] })
    const geometry = hose.geometry
    const freed = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose')
    for (let frame = 0; frame < 60; frame++) {
      held.root.position.set(0.3 + 0.1 * Math.sin(frame / 7), 1.2, -0.4)
      held.root.updateMatrixWorld(true)
      rig.update({ position: [0.02 * Math.sin(frame / 5), 1.4, 0], quaternion: [0, Math.sin(frame / 40), 0, Math.cos(frame / 40)] })
      expect(hose.geometry).toBe(geometry)
    }
    expect(freed).not.toHaveBeenCalled()
    freed.mockRestore()
    // the first ring is around the wand's end, the last around the port
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    const ringMiddle = (first: number, count: number): THREE.Vector3 => {
      const sum = new THREE.Vector3()
      for (let k = 0; k < count; k++) sum.add(new THREE.Vector3().fromBufferAttribute(position, first + k))
      return sum.multiplyScalar(1 / count)
    }
    const ring = 6
    const wand = pack.wandEnd.getWorldPosition(new THREE.Vector3())
    const port = pack.port.getWorldPosition(new THREE.Vector3())
    expect(ringMiddle(0, ring - 1).distanceTo(wand)).toBeLessThan(0.003)
    expect(ringMiddle(position.count - ring, ring - 1).distanceTo(port)).toBeLessThan(0.003)
    rig.dispose()
  })
})
