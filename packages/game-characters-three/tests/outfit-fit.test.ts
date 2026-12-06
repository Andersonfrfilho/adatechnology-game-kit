import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'

import { createPlayerAvatar, type OutfitSlot } from '../src'

type Row = (typeof GOODS_ITEMS)[number]
const itemOf = (id: string): Row => GOODS_ITEMS.find((item) => item.id === id)!
const modelOf = (id: string): THREE.Object3D => buildItem(THREE, itemOf(id) as never).root

const standing = () => {
  const avatar = createPlayerAvatar(THREE)
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const worldBox = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object)
const size = (box: THREE.Box3): THREE.Vector3 => box.getSize(new THREE.Vector3())
/** The head as drawn: the skull, hair and face meshes of the head bone (not the empty sockets). */
const headBox = (avatar: ReturnType<typeof standing>): THREE.Box3 => {
  const owner = (avatar as unknown as { rig: { headG: THREE.Object3D } }).rig.headG.children[0]!
  const head = new THREE.Box3()
  for (const child of owner.children) if ((child as THREE.Mesh).isMesh) head.union(worldBox(child))
  return head
}
const handBoxes = (avatar: ReturnType<typeof standing>): THREE.Box3[] => {
  const boxes: THREE.Box3[] = []
  avatar.root.traverse((object) => object.name.startsWith('hand_group') && boxes.push(worldBox(object)))
  return boxes
}
const wear = (avatar: ReturnType<typeof standing>, id: string, slots: readonly OutfitSlot[], extra: { sleeves?: 'short' | 'long' } = {}) => {
  avatar.outfit.wear({ id, slots, color: 0x808080, model: modelOf(id), ...extra })
  avatar.root.updateMatrixWorld(true)
  return avatar.outfit.partsOf(id).map((part) => part.object)
}

describe('worn items are their own catalogue models, fitted to the body part', () => {
  it('sneaker: the model of the item is on each foot, its length the foot\'s, its sole on the floor of the foot', () => {
    const avatar = standing()
    const feet = wear(avatar, 'sneakers', ['feet'])
    expect(feet).toHaveLength(2)
    for (const foot of feet) {
      const box = worldBox(foot)
      expect(size(box).z, 'shoe length').toBeGreaterThan(0.2)
      expect(size(box).z, 'shoe length').toBeLessThan(0.38)
      expect(box.min.y, 'sole on the floor').toBeGreaterThan(-0.05)
      expect(box.min.y, 'sole on the floor').toBeLessThan(0.06)
      let geometries = 0
      foot.traverse((object) => (object as THREE.Mesh).isMesh && geometries++)
      expect(geometries, 'the sneaker\'s own pieces').toBe(11)
    }
  })

  it('hard hat: the crown sits on the skull, the top of the crown on the top of the head, no gap', () => {
    const avatar = standing()
    const head = headBox(avatar)
    const [hat] = wear(avatar, 'hard_hat', ['head'])
    const box = worldBox(hat!)
    expect(box.max.y - head.max.y, 'crown top over the head top').toBeGreaterThanOrEqual(0)
    expect(box.max.y - head.max.y, 'crown top over the head top').toBeLessThan(0.03)
    expect(size(box).x, 'hat wide enough to cover the skull').toBeGreaterThan(size(head).x)
    expect(size(box).x, 'hat not much wider than the skull plus its brim').toBeLessThan(size(head).x * 1.6)
    expect(box.min.y, 'rim above the eyes').toBeGreaterThan(avatar.eye().y)
  })

  it('glasses: the model of the item sits on the eyes, as wide as the face', () => {
    const avatar = standing()
    const head = headBox(avatar)
    const [glasses] = wear(avatar, 'eyeglasses', ['eyes'])
    const box = worldBox(glasses!)
    const eye = avatar.eye()
    const middle = (box.min.y + box.max.y) / 2
    // the face draws its eyes a hand above the point the camera sits at
    expect(middle - eye.y, 'lenses at the drawn eyes').toBeGreaterThan(0.03)
    expect(middle - eye.y, 'lenses at the drawn eyes').toBeLessThan(0.1)
    expect(size(box).x, 'frame as wide as the face').toBeGreaterThan(size(head).x * 0.6)
    expect(size(box).x, 'frame as wide as the face').toBeLessThan(size(head).x * 1.05)
  })

  it('gloves: the model of the item wraps each hand', () => {
    const avatar = standing()
    const hands = handBoxes(avatar)
    const gloves = wear(avatar, 'leather_work_gloves', ['hands'])
    expect(gloves).toHaveLength(2)
    for (const glove of gloves) {
      const box = worldBox(glove)
      const hand = hands.find((candidate) => Math.sign(candidate.min.x + candidate.max.x) === Math.sign(box.min.x + box.max.x))!
      const overlap = box.clone().intersect(hand)
      const volume = (b: THREE.Box3) => (b.isEmpty() ? 0 : size(b).x * size(b).y * size(b).z)
      expect(volume(overlap) / volume(hand), 'glove covers the hand').toBeGreaterThan(0.5)
    }
  })

  it('a T-shirt has short sleeves: nothing is drawn over the forearm, and the sleeve ends above the elbow', () => {
    const avatar = standing()
    const parts = wear(avatar, 'tshirt', ['torso', 'arms'], { sleeves: 'short' })
    const forearmLow = avatar.hand('R').parent!.position // the forearm bone
    expect(forearmLow).toBeDefined()
    const arms = parts.filter((part) => part.name.endsWith('_arms'))
    expect(arms.length).toBeGreaterThan(0)
    for (const part of arms) expect(worldBox(part).min.y, 'sleeve end above the elbow').toBeGreaterThan(avatar.heightMetres * 0.52)
  })

  it('the hem is closed: every body mesh between the shirt and the trousers is covered, none shares a face with another', () => {
    const avatar = standing()
    wear(avatar, 'tshirt', ['torso', 'arms'])
    wear(avatar, 'jeans', ['legs'])
    const meshes: THREE.Mesh[] = []
    avatar.root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
    const hips = meshes.filter((mesh) => !mesh.name.startsWith('outfit_') && mesh.parent === (avatar.rig.fig as unknown as THREE.Object3D))
    expect(hips.length, 'the pelvis meshes are found').toBeGreaterThan(0)
    for (const mesh of meshes) {
      if (mesh.name.startsWith('outfit_')) continue
      const shells = meshes.filter((other) => other.name.startsWith('outfit_') && other.geometry === mesh.geometry && other.parent === mesh.parent)
      if (hips.includes(mesh)) expect(shells.length, 'a pelvis mesh left bare at the hem').toBeGreaterThan(0)
    }
    for (let i = 0; i < meshes.length; i++) {
      for (let j = i + 1; j < meshes.length; j++) {
        const a = meshes[i]!
        const b = meshes[j]!
        if (a.geometry !== b.geometry || a.parent !== b.parent || !(a.name.startsWith('outfit_') || b.name.startsWith('outfit_'))) continue
        const same = a.scale.distanceTo(b.scale) < 1e-4 && a.position.distanceTo(b.position) < 1e-4
        expect(same, `${a.name} and ${b.name} draw the same face`).toBe(false)
      }
    }
  })
})
