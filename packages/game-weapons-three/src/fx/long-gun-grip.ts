import type * as THREE_NS from 'three'
import type { ToolHand } from '@adatechnology/game-contracts'
import type { StockHold, StockStyle } from '../models/types'
import type { HandAnchor } from './hand-hold'
import { HAND_HOLD } from './hand-hold'

/**
 * How the trigger hand takes a long gun, from flat on the side of its grip: turned about the grip's own way up so that the palm comes from behind and over it (`turn`), the fingers lowered along the side
 * (`cant`), the hand rolled about them (`roll`), radians; how far up the grip the palm's middle is, how far off its axis, and how far it is held back along the fingers; and where the thumb's end lies along the wrist, on the hand's own side, from the top of it (`StockHold.thumbTop`), metres; null: it closes round the grip. A wrist of a one-piece stock is held from behind and over it, the thumb along it (laid over it, it hides the sights from the eyes);
 * a pistol grip as a handgun's is. `carry`: how far that hand goes round from there to carry the gun by its grip, off the trigger and all the fingers closed round the wood (`RegripPlace`): the fingers
 * go round a sporter's wrist behind the guard: one that lies straight along it touches the guard's rear end and cannot close. Found by search on the drawn hands: the index at the trigger, the palm and the fingers on the wood, the wrist in the middle of its range.
 */
export const LONG_GUN_GRIP: Record<StockStyle['grip'], { carry: readonly [turn: number, roll: number, ahead: number, up: number, out: number]; turn: number; cant: number; roll: number; up: number; off: number; along: number; thumb: { ahead: number; up: number; out: number } | null }> = {
  sporter: { carry: [-0.1375, -0.3, -0.009, 0.003, -0.0044], turn: 1.0008, cant: 0.8007, roll: -0.2869, up: -0.0157, off: 0.0243, along: 0.058, thumb: { ahead: 0.0519, up: -0.0136, out: -0.0198 } },
  pistol: { carry: [0, 0, 0, 0, 0], turn: 0.1871, cant: 0.1931, roll: 0.1393, up: 0.0015, off: 0.0391, along: 0.0363, thumb: null },
}

/** The trigger hand on a grip of that shape, from the one flat on its right side (`flat`, in the model's frame). */
export const longGunGrip = (THREE: typeof THREE_NS, flat: HandAnchor, shape: StockStyle['grip']): HandAnchor => {
  const { turn, cant, roll, up, off, along } = LONG_GUN_GRIP[shape]
  const rises = new THREE.Vector3(0, 0, -1).applyQuaternion(flat.quaternion)
  if (rises.y < 0) rises.negate()
  const axis = flat.offset.clone().setZ(0).addScaledVector(rises, up - HAND_HOLD.gripUp)
  const quaternion = new THREE.Quaternion().setFromAxisAngle(rises, turn).multiply(flat.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cant)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll))
  const back = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion), fingers = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion)
  return { part: flat.part, offset: axis.addScaledVector(back, off).addScaledVector(fingers, -along), quaternion }
}

/** What a long gun turns about off the shoulder (`LongGunPose`), wherever its grip is: metres ahead of the butt, under the bore's line and out to the hand's side. The poses were found about it. */
const POSE_PIVOT = { ahead: 0.3588, under: 0.0678, out: HAND_HOLD.gripHalfWidth + HAND_HOLD.palm } as const
export const posePivot = (THREE: typeof THREE_NS, part: THREE_NS.Object3D, rear: number, side: ToolHand): Pick<HandAnchor, 'part' | 'offset'> => ({
  part,
  offset: new THREE.Vector3(rear + POSE_PIVOT.ahead, -POSE_PIVOT.under, (side === 'L' ? -1 : 1) * POSE_PIVOT.out),
})

/** Where the thumb of a hand on that side ends on the stock, in the model's frame; null where it only closes round it. */
export const thumbOnStock = ({ grip, thumbTop }: StockHold, side: ToolHand): [number, number, number] | null => {
  const { thumb } = LONG_GUN_GRIP[grip]
  return thumb && [thumbTop[0] + thumb.ahead, thumbTop[1] + thumb.up, (side === 'L' ? 1 : -1) * thumb.out]
}
