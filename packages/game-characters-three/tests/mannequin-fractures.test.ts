import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import type { Hit, Vec3 } from '@adatechnology/game-contracts'
import { afterEach, describe, expect, it } from 'vitest'

import { MAX_FRACTURES } from '../src/mannequin'
import { createMannequinTarget } from '../src/test-area/mannequin-target'
import type { MannequinTarget } from '../src/test-area/mannequin-target'

// Owner, 2026-12-22: "nossos bonecos têm órgãos, esqueletos e músculos; quando for tiros fortes deveríamos ter fraturas expostas".
const NINE = { caliber: 9, energy: 480, mass: 7.45, ammo: 'fmj' }
const FIFTY = { caliber: 12.7, energy: 2000, mass: 19.4, ammo: 'fmj' }
let target: MannequinTarget

/** A round through the middle of a limb: at `share` of the way between two joints. */
const shootLimb = (round: Partial<Hit>, from: string, to: string, share = 0.5, aside = 0): void => {
  const { nodes, root } = target.avatar.mannequin
  root.updateMatrixWorld(true)
  const at = nodes.get(from)!.getWorldPosition(new THREE.Vector3()).lerp(nodes.get(to)!.getWorldPosition(new THREE.Vector3()), share)
  const direction: Vec3 = [0, 0, -1]
  const met = target.body.surfaceRay!({ origin: [at.x + aside, at.y, at.z + 1], direction, maxDistance: 3 })!
  target.body.hit({ type: 'ballistic', point: met.point, part: met.part, direction, ...round })
}
const drawn = (): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  target.avatar.root.traverse((object) => {
    if (object.name === 'fracture') found.push(object as THREE.Mesh)
  })
  return found
}
const LIMBS = [['hipR', 'kneeR'], ['kneeL', 'ankleL'], ['shoulderR', 'elbowR'], ['elbowL', 'wristL']] as const

describe('an open fracture of a mannequin', () => {
  afterEach(() => target.dispose())
  const make = (): void => {
    target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0] })
  }

  it.each(LIMBS)('a .50 AE through the bone between %s and %s drives it out of the limb, at the way out', (from, to) => {
    make()
    shootLimb(FIFTY, from, to)
    const [mesh] = drawn()
    expect(mesh).toBeDefined()
    // it stands on the far side of the limb, off its skin, and stays small
    mesh!.updateWorldMatrix(true, false)
    const box = new THREE.Box3().setFromObject(mesh!)
    const { nodes } = target.avatar.mannequin
    const middle = nodes.get(from)!.getWorldPosition(new THREE.Vector3()).lerp(nodes.get(to)!.getWorldPosition(new THREE.Vector3()), 0.5)
    expect(box.min.z).toBeLessThan(middle.z - 0.03)
    expect(box.getSize(new THREE.Vector3()).length()).toBeLessThan(0.16)
    expect(box.distanceToPoint(middle)).toBeLessThan(0.06)
  })

  it('a 9 mm leaves the bone inside, and a .50 AE beside the bone leaves it whole', () => {
    make()
    shootLimb(NINE, 'hipR', 'kneeR')
    shootLimb(FIFTY, 'hipR', 'kneeR', 0.5, 0.045)
    expect(drawn()).toHaveLength(0)
    expect(target.avatar.mannequin.holes.count).toBeGreaterThanOrEqual(3)
  })

  it('goes with the limb, comes off when the body is healed, and never piles up', () => {
    make()
    shootLimb(FIFTY, 'elbowL', 'wristL')
    const [mesh] = drawn()
    expect(mesh!.parent!.name).toMatch(/^(elbow|forearm)L$/)
    let freed = 0
    mesh!.geometry.addEventListener('dispose', () => freed++)
    target.clear()
    expect(drawn()).toHaveLength(0)
    expect(freed).toBe(1)
    for (let i = 0; i < MAX_FRACTURES + 3; i++) shootLimb(FIFTY, 'hipR', 'kneeR', 0.35 + i * 0.03)
    expect(drawn()).toHaveLength(MAX_FRACTURES)
  })

  it('has no two faces on one plane', () => {
    make()
    for (const [from, to] of LIMBS) shootLimb(FIFTY, from, to)
    const meshes = drawn()
    expect(meshes).toHaveLength(LIMBS.length)
    for (const mesh of meshes) {
      const hits = coincidentFacesOf(new THREE.Group().add(mesh.clone()) as never)
      expect(hits.length, describeCoincidentFaces(hits, 4)).toBe(0)
    }
  })
})
