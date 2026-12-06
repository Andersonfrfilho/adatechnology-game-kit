/**
 * Sweep: every wearable of the goods catalogue (clothes, shoes, hats, glasses, gloves, trousers, body bags) is drawn on the part of the body its wear clip names,
 * stands where that part is, is hidden from the eye with that part in first person, and comes off clean. The failure lists every item.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { WEAR_CLIP_SLOTS, wearClipOf, wearSlotsOf } from '@adatechnology/game-items'
import { GOODS_ITEMS, goodsItemUse } from '@adatechnology/game-items-goods'
import { buildItem } from '@adatechnology/game-items-three'

import { createPlayerAvatar, type OutfitSlot } from '../../src'
import { drawnGeometryOf } from '../../src/player/outfit-arms'

type Row = (typeof GOODS_ITEMS)[number] & { readonly kind: string; readonly tags?: readonly string[] }
const WEARABLES = (GOODS_ITEMS as readonly Row[]).filter((item) => item.kind === 'clothing' || (item.kind === 'bag' && (item.tags ?? []).includes('worn')))
const TOLERANCE = 0.08
/** A layer other than the body's: the room draws what a hand holds in first person on its own layer (`FIRST_PERSON_LAYER`). */
const HELD_LAYER = 5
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
const modelOf = (item: Row): THREE.Object3D => buildItem(THREE, item as never).root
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
      avatar.outfit.wear({ id: item.id, slots, color: 0x888888, model: modelOf(item) })
      avatar.root.updateMatrixWorld(true)
      const parts = avatar.outfit.partsOf(item.id)
      for (const slot of slots) {
        const ofSlot = parts.filter((part) => part.slot === slot)
        if (ofSlot.length === 0) wrong.push(`${item.id}: nothing drawn on ${slot}`)
        const [low, high] = BANDS[slot](height)
        for (const part of ofSlot) {
          const box = new THREE.Box3().setFromObject(part.object)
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
      avatar.outfit.wear({ id: item.id, slots: slotsOfItem(item), color: 0x888888, model: modelOf(item) })
      for (const part of avatar.outfit.partsOf(item.id)) {
        part.object.traverse((object) => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          const material = mesh.material as THREE.Material
          const before = material.colorWrite
          mesh.onBeforeRender(null as never, null as never, camera, mesh.geometry, material, null as never)
          const hiddenNow = !material.colorWrite
          mesh.onAfterRender(null as never, null as never, camera, mesh.geometry, material, null as never)
          if (hiddenNow !== HIDDEN_FROM_THE_EYE.includes(part.slot)) wrong.push(`${item.id}: ${part.slot} ${hiddenNow ? 'hidden' : 'drawn'} from the eye`)
          if (material.colorWrite !== before) wrong.push(`${item.id}: ${part.slot} material not restored after the draw`)
        })
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })

  it('what the hand held (hidden as it goes on, on the first-person hands\' layer) is drawn with the body once worn, so the third person sees it', () => {
    const wrong: string[] = []
    for (const item of WEARABLES) {
      const avatar = createPlayerAvatar(THREE)
      avatar.update(1 / 60, {})
      const model = modelOf(item)
      model.traverse((node) => node.layers.set(HELD_LAYER))
      // the room hides the item in the hand as the clip pulls it on (`dress`), then gives that same model to the body
      model.visible = false
      avatar.outfit.wear({ id: item.id, slots: slotsOfItem(item), color: 0x888888, model })
      for (const part of avatar.outfit.partsOf(item.id)) {
        part.object.traverse((node) => {
          if (!(node as THREE.Mesh).isMesh) return
          if (node.layers.mask !== part.object.parent!.layers.mask) wrong.push(`${item.id}: ${part.slot} drawn on layers ${node.layers.mask}, the body on ${part.object.parent!.layers.mask}`)
          for (let up: THREE.Object3D | null = node; up && up !== part.object.parent; up = up.parent) if (!up.visible) wrong.push(`${item.id}: ${part.slot} hidden (${up.name || up.type})`)
        })
      }
    }
    expect(wrong, wrong.join('\n')).toEqual([])
  })

  it('an item that covers one part of the body is worn as its own catalogue model, not a stand-in', () => {
    const wrong: string[] = []
    const single = WEARABLES.filter((item) => (item.kind === 'bag' || ((item as { protection?: { slots: string[] } }).protection?.slots ?? []).length === 1) && wearSlotsOf(item).some((slot) => ['feet', 'head', 'eyes', 'hands', 'back'].includes(slot)))
    for (const item of single) {
      const avatar = createPlayerAvatar(THREE)
      avatar.update(1 / 60, {})
      const model = modelOf(item)
      const own = new Set<string>()
      model.traverse((object) => (object as THREE.Mesh).isMesh && own.add((object as THREE.Mesh).geometry.uuid))
      avatar.outfit.wear({ id: item.id, slots: slotsOfItem(item), color: 0x888888, model })
      const worn = new Set<string>()
      // a piece fitted to the body (the arm of glasses bent off the head) is its own geometry bent: it counts as the one it was drawn from
      for (const part of avatar.outfit.partsOf(item.id)) part.object.traverse((object) => (object as THREE.Mesh).isMesh && worn.add(drawnGeometryOf((object as THREE.Mesh).geometry).uuid))
      for (const geometry of own) if (!worn.has(geometry)) wrong.push(`${item.id}: a piece of its own model is not on the body`)
      avatar.outfit.takeOff(item.id)
      const back = new Set<string>()
      model.traverse((object) => (object as THREE.Mesh).isMesh && back.add((object as THREE.Mesh).geometry.uuid))
      if ([...own].some((geometry) => !back.has(geometry))) wrong.push(`${item.id}: its own model is not given back as drawn when taken off`)
    }
    expect(single.length).toBeGreaterThan(8)
    expect(wrong, wrong.join('\n')).toEqual([])
  })
})
