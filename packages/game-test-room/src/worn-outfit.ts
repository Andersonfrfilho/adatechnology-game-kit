/**
 * What the body of the room wears: a garment put on (`wear`) is drawn on the avatar's own outfit (`RoomAvatar.outfit`, every body has one) in the colour of the item drawn in the
 * hand, and on the first-person arms (sleeve, trousers, shoes, gloved hands); taking it off (`takeOff`) gives the item back for the room to lay down again. The avatar the
 * room swaps in later is dressed with what is already worn.
 */
import type * as THREE_NS from 'three'
import { WEAR_CLIP_SLOTS } from '@adatechnology/game-items'

import type { RoomAvatar } from './avatar'

type OutfitSlot = 'torso' | 'arms' | 'legs' | 'feet' | 'head' | 'eyes' | 'hands' | 'back'
type FirstPersonDress = { dress?(colors: { skin?: number | null; sleeve?: number | null; cuff?: number | null; trouser?: number | null; shoe?: number | null; gloves?: THREE_NS.Object3D | null }): void }

export type WornGarment = { readonly id: string; readonly itemId: string; readonly clip: string; readonly color: number; readonly slots?: readonly OutfitSlot[]; readonly model?: THREE_NS.Object3D; readonly sleeves?: 'short' | 'long'; readonly fit?: 'helmet' }

/** The colour of the first mesh drawn for an item (its main colour), or a neutral grey. */
export const colorOfDrawn = (root: THREE_NS.Object3D): number => {
  let found: number | undefined
  root.traverse((object) => {
    const material = (object as THREE_NS.Mesh).material as THREE_NS.MeshStandardMaterial | undefined
    if (found === undefined && material?.color) found = material.color.getHex()
  })
  return found ?? 0x808080
}

const scaleHex = (hex: number, k: number): number => ((Math.round(((hex >> 16) & 255) * k) << 16) | (Math.round(((hex >> 8) & 255) * k) << 8) | Math.round((hex & 255) * k)) >>> 0

export const createWornOutfit = (getAvatar: () => RoomAvatar | null, firstPerson: FirstPersonDress | null) => {
  const worn: WornGarment[] = []
  /** The parts the clip dresses, and the ones the item itself says it covers (a uniform: torso, arms and legs). */
  const slotsOf = (garment: WornGarment): readonly OutfitSlot[] => [...new Set([...(((WEAR_CLIP_SLOTS as Record<string, readonly OutfitSlot[]>)[garment.clip] ?? WEAR_CLIP_SLOTS.wear) as readonly OutfitSlot[]), ...(garment.slots ?? [])])]
  const dressFirstPerson = (): void => {
    if (!firstPerson?.dress) return
    const colorOf = (slot: OutfitSlot): number | undefined => [...worn].reverse().find((garment) => slotsOf(garment).includes(slot))?.color
    const torso = colorOf('torso')
    const legs = colorOf('legs')
    const feet = colorOf('feet')
    const hands = colorOf('hands')
    const gloves = [...worn].reverse().find((garment) => slotsOf(garment).includes('hands'))?.model
    firstPerson.dress({
      sleeve: torso ?? null,
      cuff: torso === undefined ? null : scaleHex(torso, 0.72),
      trouser: legs ?? null,
      shoe: feet ?? null,
      skin: gloves ? null : (hands ?? null),
      gloves: gloves ?? null,
    })
  }
  const dressBody = (garment: WornGarment): void => {
    const { model } = garment
    // the hand hid the item as the clip pulled it on, and a scaled item's root hides the model inside it: the body copies the model as it is seen, so it is shown for the copy
    const wasHidden = model?.visible === false
    if (model && wasHidden) model.visible = true
    getAvatar()?.outfit?.wear({ id: garment.id, slots: slotsOf(garment), color: garment.color, ...(model ? { model } : {}), ...(garment.sleeves ? { sleeves: garment.sleeves } : {}), ...(garment.fit ? { fit: garment.fit } : {}) })
    if (model && wasHidden) model.visible = false
  }
  return {
    worn,
    wear(garment: WornGarment): void {
      const at = worn.findIndex((other) => other.id === garment.id)
      if (at >= 0) worn.splice(at, 1)
      worn.push(garment)
      dressBody(garment)
      dressFirstPerson()
    },
    takeOff(id: string): WornGarment | undefined {
      const at = worn.findIndex((garment) => garment.id === id)
      if (at < 0) return undefined
      const [garment] = worn.splice(at, 1)
      getAvatar()?.outfit?.takeOff(id)
      dressFirstPerson()
      return garment
    },
    /** Dresses a body the room has just taken in with what is already worn. */
    redress(): void {
      for (const garment of worn) dressBody(garment)
    },
  }
}
