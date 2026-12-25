import { HANDGUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { lockedSlideOf } from '../src/animation/context'
import { createSidearmFire } from '../src/fx/sidearm-fire'
import { buildWeaponModelById } from '../src/models'

/** Handguns whose slide has a hammer standing in it: the slide is cut for it and the hammer goes through nothing. */
const built = Object.keys(HANDGUNS).flatMap((id) => {
  const model = buildWeaponModelById(THREE, id)
  return model?.parts.slide ? [{ id, model }] : []
})
const hammered = built.filter(({ model }) => model.parts.hammer)

const meshesOf = (object: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh)
  })
  return meshes
}

describe('the slide of a pistol', () => {
  it('has pistols to check', () => {
    expect(hammered.length).toBeGreaterThanOrEqual(7)
  })

  it.each(hammered)('$id: is cut open at the rear for the hammer, which stands in the cut', ({ model }) => {
    const { slide, hammer } = model.parts
    model.root.updateMatrixWorld(true)
    const toModel = model.root.matrixWorld.clone().invert()
    const slideBox = new THREE.Box3().setFromObject(slide!)
    const rear = new THREE.Box3().setFromObject(hammer!)
    const middle = rear.getCenter(new THREE.Vector3())
    // at the height where the hammer stands before the slide: its foot may turn far under it
    middle.y = Math.min(rear.max.y, slideBox.max.y) - 0.005
    const along = new THREE.Vector3(1, 0, 0).transformDirection(toModel.clone().invert())
    const start = middle.clone().addScaledVector(along, -0.2)
    const reach = (across: number): number => {
      const origin = start.clone().add(new THREE.Vector3(0, 0, across).transformDirection(toModel.clone().invert()).multiplyScalar(Math.abs(across)))
      const [hit] = new THREE.Raycaster(origin, along).intersectObjects(meshesOf(slide!), false)
      return hit?.distance ?? Infinity
    }
    // from behind, the slide is met deeper at the hammer than on its flank
    const flank = Math.min(reach(0.0085), reach(-0.0085))
    expect(reach(0) - flank).toBeGreaterThan(0.005)
    expect(rear.intersectsBox(slideBox)).toBe(true)
  })

  it.each(built)('$id: taken up empty, it stands open; taken up loaded, it is home', ({ id, model }) => {
    const rest = model.parts.slide!.position.x
    const contract = HANDGUNS[id as keyof typeof HANDGUNS]
    createSidearmFire(model.parts, contract, false).update(1 / 60, { fired: 0, last: false, handled: false })
    expect(model.parts.slide!.position.x).toBeCloseTo(rest, 6)
    const empty = createSidearmFire(model.parts, contract, true)
    for (let i = 0; i < 30; i++) empty.update(1 / 60, { fired: 0, last: false, handled: false })
    expect(model.parts.slide!.position.x - rest).toBeCloseTo(lockedSlideOf(model.parts), 6)
    expect(Math.abs(lockedSlideOf(model.parts))).toBeGreaterThan(0.02)
    model.parts.slide!.position.x = rest
  })
})
