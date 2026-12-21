/**
 * How an undead body looks as the mannequin (owner, 2026-12-21: the horde drawn by the new body): plain data, the colours the drawing (`game-characters-three`, `HordeLook.colors`) gives its
 * mannequin, by sex. The skin goes from the living tone to the pallor of a body whose blood has stopped (greyish green to ashen), the eyelids darker, and the joint discs of the mannequin the
 * dark red of dried blood, so every joint reads as a wound. Declared design values (chosen against the street's light, no source measures an undead): torn clothes and open wounds are a later
 * front (the mannequin has no garments on the GPU yet).
 */
export type UndeadMannequinLook = {
  readonly sex: 'male' | 'female'
  readonly colors: { readonly body: number; readonly lid: number; readonly joint: number }
}

export const UNDEAD_MANNEQUIN_LOOKS: readonly UndeadMannequinLook[] = [
  { sex: 'male', colors: { body: 0x8a9078, lid: 0x5e5f50, joint: 0x4a2420 } },
  { sex: 'female', colors: { body: 0x9a8f80, lid: 0x66605a, joint: 0x4a2420 } },
]
