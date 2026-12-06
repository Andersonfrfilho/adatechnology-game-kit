import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createPlayerAvatar, type OutfitSlot } from '../src'

/** How far a garment's box may stand outside the box of the body part it belongs to (m). */
const TOLERANCE = 0.08

const rest = () => {
  const avatar = createPlayerAvatar(THREE)
  avatar.update(1 / 60, {})
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const boxOf = (object: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(object)

/** The slots and where each belongs, in the avatar's space at rest (x right, y up): a height band and whether it hangs on the body's middle or a side. */
const BANDS: Record<OutfitSlot, (height: number) => readonly [number, number]> = {
  torso: (h) => [h * 0.4, h * 0.9],
  arms: (h) => [h * 0.35, h * 0.9],
  legs: (h) => [-0.1, h * 0.55],
  feet: (h) => [-0.05, h * 0.15],
  head: (h) => [h * 0.85, h * 1.1],
  eyes: (h) => [h * 0.8, h * 1.05],
  hands: (h) => [h * 0.3, h * 0.55],
  back: (h) => [h * 0.5, h * 0.9],
}

describe('the outfit: a garment is drawn on the part of the body it covers', () => {
  for (const slot of Object.keys(BANDS) as OutfitSlot[]) {
    it(`${slot}: the worn mesh stands inside the band of that part of the body, and the garment is on`, () => {
      const avatar = rest()
      expect(avatar.outfit.worn).toEqual([])
      avatar.outfit.wear({ id: `test_${slot}`, slots: [slot], color: 0xcc3333 })
      avatar.root.updateMatrixWorld(true)
      const parts = avatar.outfit.partsOf(`test_${slot}`)
      expect(parts.length).toBeGreaterThan(0)
      const [low, high] = BANDS[slot](avatar.heightMetres)
      for (const part of parts) {
        expect(part.slot).toBe(slot)
        const box = boxOf(part.object)
        expect(box.min.y, `${slot} bottom`).toBeGreaterThanOrEqual(low - TOLERANCE)
        expect(box.max.y, `${slot} top`).toBeLessThanOrEqual(high + TOLERANCE)
        expect(Math.abs(box.max.x), `${slot} side`).toBeLessThan(0.6)
      }
      expect(avatar.outfit.worn).toEqual([`test_${slot}`])
    })
  }

  it('the garment follows the bone: the raised arm takes the sleeve with it', () => {
    const avatar = rest()
    avatar.outfit.wear({ id: 'sleeves', slots: ['arms'], color: 0x3366cc })
    const sleeves = avatar.outfit.partsOf('sleeves').map((part) => part.object)
    const centres = () => sleeves.map((mesh) => new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()))
    const before = centres()
    for (let frame = 0; frame < 30; frame++) avatar.update(1 / 30, { itemUse: { id: 'drink', position: [0, 0.2, -0.3], rotation: [0, 0, 0], body: 'mouth' } })
    avatar.root.updateMatrixWorld(true)
    const after = centres()
    expect(Math.max(...after.map((point, index) => point.distanceTo(before[index]!)))).toBeGreaterThan(0.08)
  })

  it('taking it off removes every piece and brings the bare shoe back', () => {
    const avatar = rest()
    const visibleBefore = avatar.root.children.length
    avatar.outfit.wear({ id: 'sneakers', slots: ['feet'], color: 0xffffff })
    const worn = avatar.outfit.partsOf('sneakers').map((part) => part.object)
    expect(worn.every((mesh) => mesh.parent !== null)).toBe(true)
    expect(avatar.outfit.takeOff('sneakers')).toBe(true)
    expect(worn.every((mesh) => mesh.parent === null)).toBe(true)
    expect(avatar.outfit.takeOff('sneakers')).toBe(false)
    expect(avatar.outfit.worn).toEqual([])
    expect(avatar.root.children.length).toBe(visibleBefore)
  })

  it('a second garment on the same slot replaces the first', () => {
    const avatar = rest()
    avatar.outfit.wear({ id: 'cap', slots: ['head'], color: 0x111111 })
    avatar.outfit.wear({ id: 'helmet', slots: ['head'], color: 0xeeeeee })
    expect(avatar.outfit.worn).toEqual(['helmet'])
    expect(avatar.outfit.partsOf('cap')).toEqual([])
  })
})
