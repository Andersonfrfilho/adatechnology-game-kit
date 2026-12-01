// The foam of washing on the player: the foam a use puts on what it washes (`bodyFoamOf` of game-contracts) reaches the body's own places, the body seen from its
// eyes keeps showing the foam of its hands (on the first-person arms, the body's arms being hidden from the eye), and the foam goes with the body when it is disposed.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { bodyFoamOf } from '@adatechnology/game-contracts'

import { createFirstPersonArms, createPlayerAvatar } from '../src'

const avatarOf = () => createPlayerAvatar(THREE, { cascade: false, spec: { seed: 3, fem: false } })
const meshesNamed = (root: THREE.Object3D, name: string): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = []
  root.traverse((object) => object.name === name && out.push(object as THREE.InstancedMesh))
  return out
}

describe('foam of washing on the player', () => {
  it('draws the foam of soaping the body (`body`) on the forearm and on the chest and belly', () => {
    const avatar = avatarOf()
    avatar.update(1 / 60, { speed: 0, foam: bodyFoamOf((target) => (target === 'body' ? 1 : 0)) })
    expect(avatar.foam()).toEqual({ hands: 0, arms: 12, torso: 12, hair: 0, mouth: 0 })
  })

  it('hides the foam of the body’s hands from the eye when the view draws arms of its own, and draws it on those arms instead', () => {
    const avatar = avatarOf()
    const eye = new THREE.PerspectiveCamera()
    avatar.setView('first', eye, { arms: true })
    avatar.update(1 / 60, { speed: 0, foam: { hands: 1, arms: 1 } })
    const root = avatar.root as unknown as THREE.Object3D
    const hidden = meshesNamed(root, 'foam_hands')
    expect(hidden).toHaveLength(2)
    for (const mesh of hidden) {
      const material = mesh.material as THREE.Material
      mesh.onBeforeRender({} as THREE.WebGLRenderer, new THREE.Scene(), eye, mesh.geometry, material, null as unknown as THREE.Group)
      expect(material.colorWrite).toBe(false)
      mesh.onAfterRender({} as THREE.WebGLRenderer, new THREE.Scene(), eye, mesh.geometry, material, null as unknown as THREE.Group)
    }
    const arms = createFirstPersonArms(THREE)
    const camera = new THREE.Object3D()
    camera.updateMatrixWorld(true)
    arms.update(1 / 60, { camera, stance: 'relaxed', foam: { hands: 1, arms: 0.5, torso: 1 } })
    expect(arms.foam()).toEqual({ hands: 12, arms: 6, torso: 0, hair: 0, mouth: 0 })
    expect(meshesNamed(arms.root, 'foam_hands').every((mesh) => mesh.visible)).toBe(true)
    arms.update(1 / 60, { camera, stance: 'relaxed' })
    expect(arms.foam().hands).toBe(0)
  })

  it('frees the foam with the body and with the first-person arms', () => {
    const avatar = avatarOf()
    const root = avatar.root as unknown as THREE.Object3D
    const meshes = meshesNamed(root, 'foam_hair')
    expect(meshes).toHaveLength(1)
    const mesh = meshes[0]!
    let geometryFreed = 0
    let meshFreed = 0
    mesh.geometry.addEventListener('dispose', () => geometryFreed++)
    mesh.addEventListener('dispose', () => meshFreed++)
    avatar.dispose()
    expect(meshFreed).toBe(1)
    expect(geometryFreed).toBeGreaterThan(0)
    expect(mesh.parent).toBeNull()
    const arms = createFirstPersonArms(THREE)
    const armsFoam = meshesNamed(arms.root, 'foam_hands')
    expect(armsFoam).toHaveLength(2)
    arms.dispose()
    for (const each of armsFoam) expect(each.parent).toBeNull()
  })
})
