/**
 * The room's side of a hand use (game-items `HandUseDef`): an item without a liquid eaten, taken, applied or rubbed in. It plays in the room's item-use slot like a
 * fluid use (the hand and the item follow its pose, the body takes the arms `body` names), a bite shrinks the food in the hand, and at the end the effect the catalogue
 * gave (`ModuleItemUse.effect`) is told and logged and a spent item leaves the world.
 */
import type * as THREE_NS from 'three'
import type { HandTargets, ModuleItemUse } from '@adatechnology/game-contracts'
import type { ItemUsePlayer } from '@adatechnology/game-fluids'
import { createHandUse } from '@adatechnology/game-items'
import type { HandUseBody, HandUseDef, HandUseEvent } from '@adatechnology/game-items'

import type { TestRoomItem } from './types'

/** The share of its size food keeps after the last bite, just before it is gone. */
const EATEN_SCALE = 0.35

/** A use in the room's slot that also says which arms it takes. */
export type RoomUsePlayer = ItemUsePlayer & { readonly body?: HandUseBody }

/** Plays `def` on the item drawn at `root`: the pose for the hand, the food shrinking a little at each bite, and every other action told to `onAction` (a switch, a flame, a key). */
export const createHandItemUse = (def: HandUseDef, root: THREE_NS.Object3D, onAction?: (event: HandUseEvent) => void): RoomUsePlayer => {
  const hand = createHandUse(def)
  const size = root.scale.x
  return {
    def: { id: def.id, duration: def.duration, keys: def.keys.map((key) => ({ t: key.t, position: [...key.position], rotation: [...key.rotation], action: 'none' })) },
    body: def.body,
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

/** Where the hands go for an item being used before the eye: the right hand on it, and with `two_hands` the left one beside it. */
export const usedItemTargets = (root: THREE_NS.Object3D, grip: THREE_NS.Quaternion, body: HandUseBody | undefined): HandTargets => {
  const at = root.getWorldPosition(root.position.clone())
  const quaternion: [number, number, number, number] = [grip.x, grip.y, grip.z, grip.w]
  const right = { position: [at.x, at.y, at.z] as [number, number, number], quaternion }
  if (body !== 'two_hands') return { R: right, grip: 1 }
  const side = root.position.clone().set(OTHER_HAND[0], OTHER_HAND[1], OTHER_HAND[2]).applyQuaternion(grip).add(at)
  return { R: right, L: { position: [side.x, side.y, side.z], quaternion }, grip: 1, gripL: 0.6 }
}

/** How far the fingers close with nothing in the hand (0 open, 1 a fist): a cup that holds water. */
const CUPPED_GRIP = 0.35

/**
 * The hands of a use with nothing in them (water drunk from the cupped hands, the hands washed): they go where the use's pose would put an item before the eye,
 * the same targets `usedItemTargets` gives for one held, so the pose moves the arms in both views. Its objects are its own and reused, frame after frame.
 */
export const createEmptyUseHands = (THREE: typeof THREE_NS): ((use: RoomUsePlayer, eye: THREE_NS.Object3D, yaw: number) => HandTargets) => {
  const anchor = new THREE.Object3D()
  const grip = new THREE.Quaternion()
  const turn = new THREE.Quaternion()
  const tilt = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const up = new THREE.Vector3(0, 1, 0)
  return (use, eye, yaw) => {
    const pose = use.pose()
    // the pose is in the eye's frame turned by the body's yaw (x to the right, y up, z back toward the eye), as `followHeldTarget` reads it for a held item
    turn.setFromAxisAngle(up, yaw)
    anchor.position.set(pose.position[0], pose.position[1], pose.position[2]).applyQuaternion(turn).add(eye.position)
    grip.copy(turn).multiply(tilt.setFromEuler(euler.set(pose.rotation[0], pose.rotation[1], pose.rotation[2], 'XYZ')))
    const hands = usedItemTargets(anchor, grip, use.body)
    // nothing to close on: the fingers bend only into a cup
    return { ...hands, grip: CUPPED_GRIP, ...(hands.L ? { gripL: CUPPED_GRIP } : {}) }
  }
}

/** The hand use an item offers first (a pill, an apple, soap), unless its liquid is what is eaten or drunk: then the liquid's uses alone. */
export const handUsesOf = (item: TestRoomItem | undefined, defs: readonly HandUseDef[]): string[] => {
  const clip = item?.use?.clip
  if (clip === undefined || !defs.some((def) => def.id === clip)) return []
  return item?.fluid?.uses?.some((use) => use === 'eat' || use === 'drink') ? [] : [clip]
}

/** Where `point` (world) is in the eye's frame of the hand uses: from `eye`, turned back by the body's `yaw` (x to the right, y up, z back toward the eye). */
export const inEyeFrame = (point: readonly [number, number, number], eye: readonly [number, number, number], yaw: number): [number, number, number] => {
  const dx = point[0] - eye[0]
  const dz = point[2] - eye[2]
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return [dx * cos - dz * sin, point[1] - eye[1], dx * sin + dz * cos]
}
