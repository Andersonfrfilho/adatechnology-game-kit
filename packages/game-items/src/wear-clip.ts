import type { ItemDef } from './types'

/** The hand use that puts a piece of clothing on, by the one part of the body it covers; an item covering several parts, or the body in general, is pulled over the head and down (`wear`). */
export const WEAR_CLIPS = { feet: 'wear_feet', head: 'wear_head', eyes: 'wear_eyes', hands: 'wear_hands', legs: 'wear_legs', torso: 'wear', back: 'wear_back' } as const

type WearSlot = 'feet' | 'head' | 'eyes' | 'hands' | 'legs'
const SINGLE_SLOTS: readonly WearSlot[] = ['feet', 'head', 'eyes', 'hands', 'legs']

/** The wear use of an item: by its single slot (shoes to the feet, a hat to the head, glasses to the face, gloves, trousers), a bag worn on the body to the back, the rest over the head. */
export const wearClipOf = (item: Pick<ItemDef, 'protection'> & { readonly kind?: string }): string => {
  if (item.kind === 'bag') return WEAR_CLIPS.back
  const slots = item.protection?.slots ?? []
  const only = SINGLE_SLOTS.find((slot) => slots.length === 1 && slots[0] === slot)
  return only ? WEAR_CLIPS[only] : WEAR_CLIPS.torso
}

/** The parts of the body a worn item covers, as the avatar's outfit names them: its protection slots, or the back for a bag worn on the body. */
export const wearSlotsOf = (item: Pick<ItemDef, 'protection'> & { readonly kind?: string }): readonly ('torso' | 'arms' | 'legs' | 'feet' | 'head' | 'eyes' | 'hands' | 'back')[] =>
  item.kind === 'bag' ? ['back'] : ((item.protection?.slots ?? []) as readonly ('torso' | 'arms' | 'legs' | 'feet' | 'head' | 'eyes' | 'hands')[])

/** The parts of the body each wear clip puts a garment on (the other way round from `wearClipOf`): what the room draws on the body when the clip ends. */
export const WEAR_CLIP_SLOTS = {
  wear: ['torso', 'arms'],
  wear_feet: ['feet'],
  wear_head: ['head'],
  wear_eyes: ['eyes'],
  wear_hands: ['hands'],
  wear_legs: ['legs'],
  wear_back: ['back'],
} as const
