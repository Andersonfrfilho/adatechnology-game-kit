/**
 * Sweep: every wearable of the goods catalogue (clothes, shoes, hats, glasses, gloves, trousers, body bags) is drawn on the part of the body its wear clip names,
 * stands where that part is, is hidden from the eye with that part in first person, and comes off clean. The failure lists every item.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { WEAR_CLIP_SLOTS, wearClipOf, wearSlotsOf } from '@adatechnology/game-items'
import { GOODS_ITEMS, goodsItemUse } from '@adatechnology/game-items-goods'

import { createPlayerAvatar, type OutfitSlot } from '../../src'

type Row = (typeof GOODS_ITEMS)[number] & { readonly kind: string; readonly tags?: readonly string[] }
const WEARABLES = (GOODS_ITEMS as readonly Row[]).filter((item) => item.kind === 'clothing' || (item.kind === 'bag' && (item.tags ?? []).includes('worn')))
const TOLERANCE = 0.08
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
const HIDDEN_FROM_THE_EYE: readonly OutfitSlot[] = ['arms', 'hands', 'head', 'eyes']

/** What the room dresses when the item is put on: the parts its clip dresses and the parts the item itself says it covers (`effect.params.slots`). */
const slotsOfItem = (item: Row): readonly OutfitSlot[] => [
  ...new Set([...(WEAR_CLIP_SLOTS[wearClipOf(item) as keyof typeof WEAR_CLIP_SLOTS] as readonly OutfitSlot[]), ...((goodsItemUse(item)?.effect?.params?.slots as readonly OutfitSlot[] | undefined) ?? [])]),
]

describe('outfit sweep: every wearable ends worn on its body part, in both cameras', () => {
  it('the slots of the wear clip are the slots the item covers', () => {
    const wrong = WEARABLES.filter((item) => !wearSlotsOf(item).every((slot) => slotsOfItem(item).includes(slot)))
    expect(WEARABLES.length).toBeGreaterThan(20)
    expect(wrong.map((item) => item.id), 'items put on without dressing every part of the body they cover').toEqual([])
  })

  it('third person: each item draws a mesh on every part it covers, inside that part\'s band, and the body is restored when it comes off', () => {
    const wrong: string[] = []
    for (const item of WEARABLES) {
      const avatar = createPlayerAvatar(THREE)
      avatar.update(1 / 60, {})
      avatar.root.updateMatrixWorld(true)
      const height = avatar.heightMetres
      const slots = slotsOfItem(item)
      avatar.outfit.wear({ id: item.id, slots, color: 0x888888 })
      avatar.root.updateMatrixWorld(true)
      const parts = avatar.outfit.partsOf(item.id)
      for (const slot of slots) {
        const ofSlot = parts.filter((part) => part.slot === slot)
        if (ofSlot.length === 0) wrong.push(`${item.id}: nothing drawn on ${slot}`)
        const [low, high] = BANDS[slot](height)
        for (const part of ofSlot) {
          const box = new THREE.Box3().setFromObject(part.mesh)
          if (box.min.y < low - TOLERANCE || box.max.y > high + TOLERANCE) wrong.push(`${item.id}: ${slot} mesh at y ${box.min.y.toFixed(2)}..${box.max.y.toFixed(2)}, out of ${low.toFixed(2)}..${high.toFixed(2)}`)
        }
      }
      if (!avatar.outfit.worn.includes(item.id)) wrong.push(`${item.id}: not listed as worn`)
      avatar.outfit.takeOff(item.id)
      if (avatar.outfit.worn.length !== 0 || avatar.outfit.partsOf(item.id).length !== 0) wrong.push(`${item.id}: still on after taking it off`)
    }
    expect(wrong, `${wrong.length} problems over ${WEARABLES.length} wearables:\n${wrong.join('\n')}`).toEqual([])
  })

  it('first person: what covers the arms, hands, head or eyes is hidden from the eye with them; the rest stays drawn', () => {
    const wrong: string[] = []
    const camera = new THREE.PerspectiveCamera()
    for (const item of WEARABLES) {
      const avatar = createPlayerAvatar(THREE)
      avatar.update(1 / 60, {})
      avatar.setView('first', camera, { arms: true })
      avatar.outfit.wear({ id: item.id, slots: slotsOfItem(item), color: 0x888888 })
      for (const part of avatar.outfit.partsOf(item.id)) {
        const material = part.mesh.material as THREE.Material
        const before = material.colorWrite
        part.mesh.onBeforeRender(null as never, null as never, camera, part.mesh.geometry, material, null as never)
        const hiddenNow = !material.colorWrite
        part.mesh.onAfterRender(null as never, null as never, camera, part.mesh.geometry, material, null as never)
        if (hiddenNow !== HIDDEN_FROM_THE_EYE.includes(part.slot)) wrong.push(`${item.id}: ${part.slot} ${hiddenNow ? 'hidden' : 'drawn'} from the eye`)
        if (material.colorWrite !== before) wrong.push(`${item.id}: ${part.slot} material not restored after the draw`)
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })
})
