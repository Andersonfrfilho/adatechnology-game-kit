/**
 * The levels of the body, as data (spec 027, niveis-musculos-orgaos.md): what each shows. `skin` is the opacity of the skin (and of the lids: 0 hides it), `bones` the skeleton (the
 * bones of BodyParts3D registered on the body, anatomy/), `muscles` the muscles (BodyParts3D's, skinned to the joints they cross, anatomy/muscles.ts), `hardware` the
 * mannequin's joint balls and pins (not anatomy: shown with the opaque skin only), `hair` the hair. A level of organs is one more entry here (and the layer it draws), nothing
 * else changes: the order of the array is the order of the bench's slider.
 */
export type BodyLevel = { readonly id: string; readonly skin: number; readonly bones: boolean; readonly muscles: boolean; readonly hardware: boolean; readonly hair: boolean }
/** Drawing choice, not anatomy: how see-through the skin is at the translucent level. */
const TRANSLUCENT = 0.3
export const BODY_LEVELS: readonly BodyLevel[] = [
  { id: 'skin', skin: 1, bones: false, muscles: false, hardware: true, hair: true },
  { id: 'skin_translucent', skin: TRANSLUCENT, bones: true, muscles: false, hardware: false, hair: false },
  // the muscles over the bones, with no skin: the bones show where no muscle covers them (the skull, the shin, the joints)
  { id: 'muscles', skin: 0, bones: true, muscles: true, hardware: false, hair: false },
  { id: 'skeleton', skin: 0, bones: true, muscles: false, hardware: false, hair: false },
]
