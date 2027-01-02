/**
 * The levels of the body, as data (spec 027, niveis-musculos-orgaos.md): what each shows. `skin` is the opacity of the skin (and of the lids: 0 hides it), `bones` the skeleton (the
 * bones of BodyParts3D registered on the body, anatomy/), `muscles` the muscles (BodyParts3D's, skinned to the joints they cross, anatomy/muscles.ts), `organs` the organs
 * (anatomy/organs.ts), `hardware` the mannequin's joint balls and pins (not anatomy: shown with the opaque skin only), `hair` the hair. The order of the array is the order of the
 * bench's slider: it builds up from the skeleton to the complete mannequin.
 */
export type BodyLevel = {
  readonly id: string
  readonly skin: number
  readonly bones: boolean
  readonly muscles: boolean
  /** The organs of the head, the neck, the chest, the abdomen and the pelvis (scaled to ICRP 89's masses, anatomy/organs.ts). */
  readonly organs: boolean
  readonly hardware: boolean
  readonly hair: boolean
}
/** Drawing choice, not anatomy: how see-through the skin is at the translucent level. */
const TRANSLUCENT = 0.3
export const BODY_LEVELS: readonly BodyLevel[] = [
  { id: 'skeleton', skin: 0, bones: true, muscles: false, organs: false, hardware: false, hair: false },
  // the muscles over the bones, with no skin: the bones show where no muscle covers them (the skull, the shin, the joints)
  { id: 'muscles', skin: 0, bones: true, muscles: true, organs: false, hardware: false, hair: false },
  // the organs in their cavities, seen through the rib cage and the pelvis
  { id: 'organs', skin: 0, bones: true, muscles: false, organs: true, hardware: false, hair: false },
  // bones, muscles and organs in the same pose; the bones and the muscles see-through so the organs show (anatomy/levels.ts)
  { id: 'combined', skin: 0, bones: true, muscles: true, organs: true, hardware: false, hair: false },
  { id: 'skin', skin: 1, bones: false, muscles: false, organs: false, hardware: true, hair: true },
]

/** The SDK also supports the translucent overlay for diagnostic callers. */
export const TRANSLUCENT_LEVEL: BodyLevel = { id: 'skin_translucent', skin: TRANSLUCENT, bones: true, muscles: false, organs: false, hardware: false, hair: false }
/** The skin see-through over the bones and the organs: what a round goes through (a shooting range). */
export const XRAY_LEVEL: BodyLevel = { id: 'xray', skin: TRANSLUCENT, bones: true, muscles: false, organs: true, hardware: false, hair: false }
