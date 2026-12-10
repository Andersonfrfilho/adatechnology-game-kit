/**
 * Where a thing in the hands goes when it is not simply held in the palm (`HeldHands.item`): a thing being used (a drink raised to the mouth, a lid turned) rides the hand by the
 * use's own pose, and with no body it floats in front of the eye. Writes the place of its middle, its turn, and the turn of the wrist that holds it (for the hand on a lid).
 */
import { HAND_USE_MOUTH } from '@adatechnology/game-items'
import { itemPoseBetweenPalms, itemPoseForLeftUse, itemPoseIntoMouth, mouthNod } from '@adatechnology/game-player'
import type { ItemGrip, UseTips } from '@adatechnology/game-player'
import type * as THREE_NS from 'three'

import type { RoomUsePlayer } from './hand-item-use'

export type HeldFollowParams = {
  readonly THREE: typeof THREE_NS
  /** The hand socket that holds it, or null with no body. */
  readonly hand: THREE_NS.Object3D | null
  /** Where the hands carry it, when they do (both hands, the off hand): its middle there instead of at the socket. */
  readonly carried: readonly [number, number, number] | null
  /** The pose of the use going on (position in the eye's frame, rotation as Euler XYZ), or null. */
  readonly use: { readonly position: readonly number[]; readonly rotation: readonly number[] } | null
  /** A drink, a sip or a chug: the thing tips up toward the mouth. */
  readonly isDrink: boolean
  /** The use names where the thing's end goes (`holdUseByEnd`): a drink's pose then needs no lowering of the thing's middle under the mouth. */
  readonly byEnd?: boolean
  readonly yaw: number
  /** The player's turn of the thing (R key) and its tip forward (pouring). */
  readonly turn: { readonly yaw: number; readonly tilt: number }
  readonly camera: THREE_NS.Object3D
}

export type HeldFollowOut = { readonly position: THREE_NS.Vector3; readonly target: THREE_NS.Quaternion; readonly grip: THREE_NS.Quaternion }

/** Most the wrist bends back and forward (radians) following the thing it holds. */
const WRIST = [-1.35, 1.25] as const

export function followHeldTarget(params: HeldFollowParams, out: HeldFollowOut): void {
  const { THREE, use, isDrink, turn } = params
  const up = new THREE.Vector3(0, 1, 0)
  const frame = new THREE.Quaternion().setFromAxisAngle(up, params.yaw)
  const spin = new THREE.Quaternion().setFromAxisAngle(up, turn.yaw)
  const euler = (x: number): THREE_NS.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, use?.rotation[1] ?? 0, use?.rotation[2] ?? 0, 'XYZ'))
  const wrist = (x: number): number => Math.max(WRIST[0], Math.min(WRIST[1], x))
  if (params.hand) {
    // with a body the thing rides its hand in both views, and tilts with the use or the pour
    const rx = use ? (isDrink ? Math.abs(use.rotation[0] ?? 0) * 0.9 : (use.rotation[0] ?? 0)) : -turn.tilt
    out.grip.copy(frame).multiply(euler(wrist(rx)))
    out.target.copy(frame).multiply(euler(rx)).multiply(spin)
    const at = params.carried ? out.position.set(params.carried[0], params.carried[1], params.carried[2]) : params.hand.getWorldPosition(out.position)
    at.add(new THREE.Vector3(-0.02, 0.015, -0.04).applyQuaternion(out.grip))
    return
  }
  if (use) {
    const raise = isDrink && !params.byEnd ? Math.max(0, Math.min(1, ((use.position[1] ?? 0) + 0.2) / 0.22)) : 0
    const local = new THREE.Vector3((use.position[0] ?? 0) + (isDrink ? 0.02 * raise : 0), (use.position[1] ?? 0) - (isDrink ? 0.08 * raise : 0), (use.position[2] ?? 0) - (isDrink ? 0.05 * raise : 0))
    out.position.copy(local.applyQuaternion(frame).add(params.camera.position))
    const rx = isDrink ? Math.abs(use.rotation[0] ?? 0) * 0.85 : (use.rotation[0] ?? 0)
    out.grip.copy(frame).multiply(euler(wrist(rx)))
    out.target.copy(frame).multiply(euler(rx)).multiply(spin)
    return
  }
  // no body to hold it: the thing floats in front of the eye
  out.position.set(0.05, -0.28, -1.15).applyMatrix4(params.camera.matrixWorld)
  const tip = new THREE.Vector3(1, 0, 0)
  out.grip.copy(frame).multiply(new THREE.Quaternion().setFromAxisAngle(tip, Math.max(WRIST[0], -turn.tilt)))
  out.target.setFromAxisAngle(up, params.yaw + turn.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(tip, -turn.tilt))
}

/**
 * The place and turn `followHeldTarget` wrote for a use played by the left hand, as the left hand's own grip holds the thing (`itemPoseForLeftUse`): the use's pose is in the
 * eye's frame turned by the body's yaw, so it is taken there, made over, and brought back.
 */
export function holdOnLeftHand(params: { readonly THREE: typeof THREE_NS; readonly yaw: number; readonly camera: THREE_NS.Object3D; readonly grips: { readonly right: ItemGrip; readonly left: ItemGrip } }, out: HeldFollowOut): void {
  const { THREE, grips } = params
  const frame = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), params.yaw)
  const inverse = frame.clone().invert()
  const local = out.position.clone().sub(params.camera.position).applyQuaternion(inverse)
  const turn = inverse.multiply(out.target)
  const made = itemPoseForLeftUse({ position: [local.x, local.y, local.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }, grips.right, grips.left)
  out.position.set(made.position[0], made.position[1], made.position[2]).applyQuaternion(frame).add(params.camera.position)
  out.target.copy(frame).multiply(new THREE.Quaternion(made.quaternion[0], made.quaternion[1], made.quaternion[2], made.quaternion[3]))
}

/**
 * A use that puts the thing into the mouth (game-items `entersTheMouth`): its pose names where the thing's end goes and how the hand is turned (game-player `itemPoseIntoMouth`),
 * the same for every thing, so `followHeldTarget`'s pose is taken into the eye's frame, made over into the thing's middle and turn as the hand that plays the use holds it, and
 * brought back. `size` and `tips` are the thing's box and tips as they are now (a bitten food is smaller).
 */
export function holdUseByEnd(
  params: { readonly THREE: typeof THREE_NS; readonly yaw: number; readonly camera: THREE_NS.Object3D; readonly hand: 'R' | 'L'; readonly grips: { readonly R: ItemGrip; readonly L: ItemGrip }; readonly size: readonly number[]; readonly tips?: UseTips },
  out: HeldFollowOut,
): void {
  const { THREE } = params
  const frame = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), params.yaw)
  const inverse = frame.clone().invert()
  const local = out.position.clone().sub(params.camera.position).applyQuaternion(inverse)
  const turn = inverse.multiply(out.target)
  const made = itemPoseIntoMouth({ played: { position: [local.x, local.y, local.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }, hand: params.hand, grips: params.grips, size: params.size, ...(params.tips ? { tips: params.tips } : {}) })
  out.position.set(made.position[0], made.position[1], made.position[2]).applyQuaternion(frame).add(params.camera.position)
  out.target.copy(frame).multiply(new THREE.Quaternion(made.quaternion[0], made.quaternion[1], made.quaternion[2], made.quaternion[3]))
}

/**
 * A use worked between both palms (`RoomUsePlayer.palms`) or between the palm and the body (`againstBody`): its pose names where the thing's middle goes and how the pair of hands is turned (game-player `itemPoseBetweenPalms`), the
 * same for every thing, so `followHeldTarget`'s pose is taken into the eye's frame, made over into the thing's turn as the hand that plays the use holds it, and brought back.
 */
export function holdBetweenPalms(
  params: { readonly THREE: typeof THREE_NS; readonly yaw: number; readonly camera: THREE_NS.Object3D; readonly hand: 'R' | 'L'; readonly grips: { readonly R: ItemGrip; readonly L: ItemGrip } },
  out: HeldFollowOut,
): void {
  const { THREE } = params
  const frame = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), params.yaw)
  const inverse = frame.clone().invert()
  const local = out.position.clone().sub(params.camera.position).applyQuaternion(inverse)
  const turn = inverse.multiply(out.target)
  const made = itemPoseBetweenPalms({ played: { position: [local.x, local.y, local.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }, hand: params.hand, grips: params.grips })
  out.target.copy(frame).multiply(new THREE.Quaternion(made.quaternion[0], made.quaternion[1], made.quaternion[2], made.quaternion[3]))
}

/** How far the first-person eye looks down (`Player.setNod`) while `use` puts the thing into the mouth: by how near its end is to the mouth (game-player `mouthNod`); 0 otherwise. */
export function useNod(use: RoomUsePlayer | null, firstPerson: boolean): number {
  if (!firstPerson || !use?.intoTheMouth) return 0
  const [x = 0, y = 0, z = 0] = use.pose().position
  return mouthNod(Math.hypot(x - HAND_USE_MOUTH[0], y - HAND_USE_MOUTH[1], z - HAND_USE_MOUTH[2]))
}

export type AimHeldUseParams = {
  readonly THREE: typeof THREE_NS
  /** The use being played by the working hand. */
  readonly work: RoomUsePlayer | null
  readonly hand: 'R' | 'L'
  readonly isDrink: boolean
  readonly yaw: number
  readonly turn: { readonly yaw: number; readonly tilt: number }
  readonly camera: THREE_NS.Object3D
  /** How each hand would hold the thing, and how the working hand holds it now. */
  readonly grips: { readonly R: ItemGrip | null; readonly L: ItemGrip | null; readonly working: ItemGrip | null }
  /** The thing's box (metres) and its drawn tips (`PieceLift.tips`), as it was taken: a bitten food is scaled by the use's `kept`. */
  readonly size: { readonly x: number; readonly y: number; readonly z: number }
  readonly tips: ReadonlyArray<readonly [number, number, number]>
}

/**
 * Where a use in view sends the thing (and with it the hand: the room sends the hand where its pose takes the thing, and the thing rides the hand as drawn, so it never leaves
 * the palm when the arm or the wrist cannot follow the pose; docs/checklist-ajustes.md §0 grupo B): a use into the mouth puts the thing's end there (`holdUseByEnd`), a use between the
 * palms turns the hands (`holdBetweenPalms`), and any
 * other use played by the left hand is the right one's mirror image (`holdOnLeftHand`).
 */
export function aimHeldUse(params: AimHeldUseParams, out: HeldFollowOut): void {
  const { THREE, work, grips, yaw, camera } = params
  const byEnd = work?.intoTheMouth === true
  followHeldTarget({ THREE, hand: null, carried: null, use: work?.pose() ?? null, isDrink: params.isDrink, byEnd, yaw, turn: params.turn, camera }, out)
  if (byEnd && grips.R && grips.L) {
    const kept = work?.kept ?? 1
    const size = [params.size.x * kept, params.size.y * kept, params.size.z * kept]
    holdUseByEnd({ THREE, yaw, camera, hand: params.hand, grips: { R: grips.R, L: grips.L }, size, tips: params.tips.map(([x, y, z]) => [x * kept, y * kept, z * kept] as const) }, out)
  } else if ((work?.palms === true || work?.againstBody === true) && grips.R && grips.L) holdBetweenPalms({ THREE, yaw, camera, hand: params.hand, grips: { R: grips.R, L: grips.L } }, out)
  else if (params.hand === 'L' && grips.working && grips.R) holdOnLeftHand({ THREE, yaw, camera, grips: { right: grips.R, left: grips.working } }, out)
}
