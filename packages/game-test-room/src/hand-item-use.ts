/**
 * The room's side of a hand use (game-items `HandUseDef`): an item without a liquid eaten, taken, applied or rubbed in. It plays in the room's item-use slot like a
 * fluid use (the hand and the item follow its pose, the body takes the arms `body` names), a bite shrinks the food in the hand, and at the end the effect the catalogue
 * gave (`ModuleItemUse.effect`) is told and logged and a spent item leaves the world.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, ModuleItemUse } from '@adatechnology/game-contracts'
import type { ItemUsePlayer } from '@adatechnology/game-fluids'
import { createHandUse, entersTheMouth } from '@adatechnology/game-items'
import type { HandUseBody, HandUseDef, HandUseEvent } from '@adatechnology/game-items'
import { handPoseOnItem, itemPoseInHand } from '@adatechnology/game-player'
import type { ItemGrip, Pose } from '@adatechnology/game-player'

import type { TestRoomItem } from './types'

/** The share of its size food keeps after the last bite, just before it is gone. */
const EATEN_SCALE = 0.35

/**
 * A use in the room's slot that also says which arms it takes, and whether it puts the thing into the mouth (game-items `entersTheMouth`): then its pose names where the
 * thing's end goes (`holdUseByEnd`), and `kept` is the share of its size the food keeps after the bites so far.
 */
export type RoomUsePlayer = ItemUsePlayer & { readonly body?: HandUseBody; readonly intoTheMouth?: boolean; readonly kept?: number }

/** Plays `def` on the item drawn at `root`: the pose for the hand, the food shrinking a little at each bite, and every other action told to `onAction` (a switch, a flame, a key). */
export const createHandItemUse = (def: HandUseDef, root: THREE_NS.Object3D, onAction?: (event: HandUseEvent) => void): RoomUsePlayer => {
  const hand = createHandUse(def)
  const size = root.scale.x
  return {
    def: { id: def.id, duration: def.duration, keys: def.keys.map((key) => ({ t: key.t, position: [...key.position], rotation: [...key.rotation], action: 'none' })) },
    body: def.body,
    intoTheMouth: entersTheMouth(def),
    get kept() {
      return root.scale.x / size
    },
    get time() {
      return hand.time
    },
    get done() {
      return hand.done
    },
    pose: () => hand.pose(),
    update: (dt) => {
      for (const event of hand.update(dt)) {
        if (event.action === 'bite') root.scale.setScalar(size * (1 - (1 - EATEN_SCALE) * event.share))
        else onAction?.(event)
      }
      return []
    },
    cancel: () => {
      hand.cancel()
      root.scale.setScalar(size)
    },
  }
}

/** A use played backwards (a garment put on, taken off): the same hand path from its end to its start, the actions where they were on the way. */
export const reversedHandUse = (def: HandUseDef): HandUseDef => ({ ...def, keys: [...def.keys].reverse().map((key) => ({ ...key, t: def.duration - key.t })) })

type Translate = (key: string, vars?: Record<string, string | number>) => string

/** What the use gave, in words (`effect.<id>` of the room's strings with the effect's numbers). */
export const handUseEffectText = (use: ModuleItemUse, t: Translate): string => {
  const effect = use.effect
  if (!effect) return t('effect.none')
  const numbers: Record<string, string | number> = {}
  for (const [key, value] of Object.entries({ ...effect.params, satiety: effect.satiety, hydration: effect.hydration })) {
    if (typeof value === 'number') numbers[key] = value > 0 ? `+${Math.round(value)}` : Math.round(value)
  }
  if (typeof effect.params?.amount === 'number') numbers.amount = Math.round(effect.params.amount)
  const text = t(`effect.${effect.id}`, numbers)
  return text === `effect.${effect.id}` ? effect.id : text
}

/** The other hand beside the one that holds the item, in the item's frame (metres): soap between the palms, a dressing held on the forearm. */
const OTHER_HAND: readonly [number, number, number] = [-0.09, 0, 0.02]

/** Where a use sends the hands (`usedPoseTargets`): the place and turn of the thing the use takes (its middle, as the use's pose has it), the grip it is held by, which arms take part and which hand holds it. */
export type UsedPose = {
  readonly position: { readonly x: number; readonly y: number; readonly z: number }
  /** The thing's turn at that place. */
  readonly turn: { readonly x: number; readonly y: number; readonly z: number; readonly w: number }
  /** How the hand holds the thing (`gripOfItem` of game-player): the palm goes where this puts the thing at `position`, never at the thing's middle. */
  readonly grip: ItemGrip
  readonly body: HandUseBody | undefined
  readonly hand: 'R' | 'L'
}

/**
 * Where the hands go for an item being used before the eye: the hand that holds it on the grip that puts the item at the place the use's pose takes it (`handPoseOnItem`), and with
 * `two_hands` the other one beside it, on the other side of the item (the mirror image for a left hand).
 */
export const usedPoseTargets = ({ position, turn, grip, body, hand }: UsedPose): HandTargets => {
  const item: Pose = { position: [position.x, position.y, position.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
  const holding = handPoseOnItem(item, grip)
  const holdingPose = { position: [...holding.position] as [number, number, number], quaternion: [...holding.quaternion] as [number, number, number, number] }
  if (body !== 'two_hands') return hand === 'R' ? { R: holdingPose, grip: grip.grip } : { L: holdingPose, gripL: grip.grip }
  const across = hand === 'R' ? OTHER_HAND[0] : -OTHER_HAND[0]
  // the other hand's offset turned by the item's turn: q v q* written out, so no three.js object is needed
  const { x: qx, y: qy, z: qz, w: qw } = turn
  const [vx, vy, vz] = [across, OTHER_HAND[1], OTHER_HAND[2]]
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  const side: [number, number, number] = [position.x + vx + qw * tx + (qy * tz - qz * ty), position.y + vy + qw * ty + (qz * tx - qx * tz), position.z + vz + qw * tz + (qx * ty - qy * tx)]
  const other = { position: side, quaternion: holdingPose.quaternion }
  return hand === 'R' ? { R: holdingPose, L: other, grip: grip.grip, gripL: 0.6 } : { L: holdingPose, R: other, gripL: grip.grip, grip: 0.6 }
}

/** `usedPoseTargets` with the item where it is drawn now (`root`): the off hand's thing, which rides the use's pose itself. */
export const usedItemTargets = (root: THREE_NS.Object3D, grip: ItemGrip, body: HandUseBody | undefined, hand: 'R' | 'L' = 'R'): HandTargets =>
  usedPoseTargets({ position: root.getWorldPosition(root.position.clone()), turn: root.quaternion, grip, body, hand })

/** How far the fingers close with nothing in the hand (0 open, 1 a fist): a cup that holds water. */
const CUPPED_GRIP = 0.35
/** Half the gap between the middles of two palms cupped side by side, metres. */
const CUPPED_HALF_GAP = 0.045
/** How far the fingertips may rise toward the face as the hands come up to the mouth, radians. */
const CUPPED_TILT_MAX = 0.7

/**
 * The hands of a use with nothing in them (water drunk from the cupped hands, the hands washed): where the use's pose would put an item before the eye, the two palms
 * side by side, facing up, the fingers ahead and rising toward the face as the pose lifts. One hand's frame (`HandPose`: +x to the knuckles, +y the back) serves both,
 * since a left hand is its mirror. With `body` other than `two_hands` the right hand alone. Its objects are its own and reused, frame after frame.
 */
export const createEmptyUseHands = (THREE: typeof THREE_NS): ((use: RoomUsePlayer, eye: THREE_NS.Object3D, yaw: number) => HandTargets) => {
  const middle = new THREE.Vector3()
  const side = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const tilt = new THREE.Quaternion()
  const palm = new THREE.Quaternion()
  const cupped = new THREE.Quaternion()
  // fingers ahead (-z), back of the hand down (-y), little finger inward (-x) at yaw 0
  cupped.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)))
  const up = new THREE.Vector3(0, 1, 0)
  const across = new THREE.Vector3(1, 0, 0)
  const right: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const left: HandPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  const both: HandTargets = { R: right, L: left, grip: CUPPED_GRIP, gripL: CUPPED_GRIP }
  const one: HandTargets = { R: right, grip: CUPPED_GRIP }
  const place = (pose: HandPose, at: THREE_NS.Vector3): void => {
    pose.position[0] = at.x
    pose.position[1] = at.y
    pose.position[2] = at.z
    pose.quaternion[0] = palm.x
    pose.quaternion[1] = palm.y
    pose.quaternion[2] = palm.z
    pose.quaternion[3] = palm.w
  }
  return (use, eye, yaw) => {
    const pose = use.pose()
    // the pose is in the eye's frame turned by the body's yaw (x to the right, y up, z back toward the eye), as `followHeldTarget` reads it for a held item
    turn.setFromAxisAngle(up, yaw)
    middle.set(pose.position[0], pose.position[1], pose.position[2]).applyQuaternion(turn).add(eye.position)
    palm.copy(turn).multiply(tilt.setFromAxisAngle(across, Math.min(CUPPED_TILT_MAX, Math.abs(pose.rotation[0])))).multiply(cupped)
    if (use.body !== 'two_hands') {
      place(right, middle)
      return one
    }
    side.set(CUPPED_HALF_GAP, 0, 0).applyQuaternion(turn)
    place(right, middle.add(side))
    place(left, middle.sub(side).sub(side))
    return both
  }
}

/** The hand use an item offers first (a pill, an apple, soap), unless its liquid is what is eaten or drunk: then the liquid's uses alone. */
export const handUsesOf = (item: TestRoomItem | undefined, defs: readonly HandUseDef[]): string[] => {
  const clip = item?.use?.clip
  if (clip === undefined || !defs.some((def) => def.id === clip)) return []
  return item?.fluid?.uses?.some((use) => use === 'eat' || use === 'drink') ? [] : [clip]
}

/** How the hand holds the item besides its size (game-player `ItemGripOptions`): upright when it stands on its base, toward its base when it goes into the mouth. */
export const holdOptionsOf = (item: TestRoomItem | undefined, defs: readonly HandUseDef[]): { readonly upright: boolean; readonly intoTheMouth: boolean } => {
  const def = defs.find((candidate) => candidate.id === item?.use?.clip)
  return { upright: item?.upright === true, intoTheMouth: def !== undefined && entersTheMouth(def) }
}

/** Where `point` (world) is in the eye's frame of the hand uses: from `eye`, turned back by the body's `yaw` (x to the right, y up, z back toward the eye). */
export const inEyeFrame = (point: readonly [number, number, number], eye: readonly [number, number, number], yaw: number): [number, number, number] => {
  const dx = point[0] - eye[0]
  const dz = point[2] - eye[2]
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return [dx * cos - dz * sin, point[1] - eye[1], dx * sin + dz * cos]
}

/**
 * The thing used rides the hand where the arm took it (`reached`, world space): its middle in the grip of that hand, so it never leaves the palm when the arm or the wrist could not
 * follow the use's pose. `local` is the thing's middle in its own frame (metres from `root`'s origin); `root` is written.
 */
export const seatInReachedHand = (root: THREE_NS.Object3D, local: THREE_NS.Vector3, reached: HandPose, grip: ItemGrip): void => {
  const seated = itemPoseInHand({ position: reached.position, quaternion: reached.quaternion }, grip)
  root.quaternion.set(seated.quaternion[0], seated.quaternion[1], seated.quaternion[2], seated.quaternion[3])
  const offset = local.clone().applyQuaternion(root.quaternion)
  root.position.set(seated.position[0] - offset.x, seated.position[1] - offset.y, seated.position[2] - offset.z)
  root.updateMatrixWorld(true)
}
