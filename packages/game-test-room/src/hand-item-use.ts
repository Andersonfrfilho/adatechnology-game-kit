/**
 * The room's side of a hand use (game-items `HandUseDef`): an item without a liquid eaten, taken, applied or rubbed in. It plays in the room's item-use slot like a
 * fluid use (the hand and the item follow its pose, the body takes the arms `body` names), a bite shrinks the food in the hand, and at the end the effect the catalogue
 * gave (`ModuleItemUse.effect`) is told and logged and a spent item leaves the world.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, ModuleItemUse } from '@adatechnology/game-contracts'
import type { ItemUsePlayer } from '@adatechnology/game-fluids'
import { LIQUIDS } from '@adatechnology/game-fluids'
import { createHandUse, entersTheMouth, handUseCatchAt } from '@adatechnology/game-items'
import type { HandUseBody, HandUseDef, HandUseEvent } from '@adatechnology/game-items'
import { edgeHand, facingHand, handPoseOnItem, itemPoseInHand, palmsHandTurn } from '@adatechnology/game-player'
import type { ItemGrip, Pose } from '@adatechnology/game-player'

import { createBodyUseOther } from './body-use-other'
import type { BodyUseOtherParams } from './body-use-other'

import type { TestRoomItem } from './types'

/** The share of its size food keeps after the last bite, just before it is gone. */
const EATEN_SCALE = 0.35

/**
 * A use in the room's slot that also says which arms it takes, and whether it puts the thing into the mouth (game-items `entersTheMouth`): then its pose names where the
 * thing's end goes (`holdUseByEnd`), and `kept` is the share of its size the food keeps after the bites so far. `palms`: it is worked between both palms (game-items
 * `HandUseDef.between`), its pose turning the hands (`holdBetweenPalms`) and the other hand facing the one that holds it. `againstBody`: worked between the palm and the
 * body (`between: 'body'`), its pose turning the hand that holds it the same way, and `otherHand` says where the other hand goes for the surface the palm works now.
 * `caught`: how full the hands are of the water they catch to drink (game-items `handUseCatchAt`), 0..1. `byEdges`: held up in both hands by its side edges.
 */
export type RoomUsePlayer = ItemUsePlayer & {
  readonly body?: HandUseBody
  readonly intoTheMouth?: boolean
  readonly kept?: number
  readonly palms?: boolean
  /** It is held up in both hands by its two side edges (a `two_hands` use with nothing between the palms: a sheet read), game-player `edgeGripOf`. */
  readonly byEdges?: boolean
  readonly againstBody?: boolean
  readonly caught?: number
  otherHand?(params: Omit<BodyUseOtherParams, 'time'>): Pose | null
}

/** Plays `def` on the item drawn at `root`: the pose for the hand, the food shrinking a little at each bite, and every other action told to `onAction` (a switch, a flame, a key). */
export const createHandItemUse = (def: HandUseDef, root: THREE_NS.Object3D, onAction?: (event: HandUseEvent) => void): RoomUsePlayer => {
  const hand = createHandUse(def)
  const size = root.scale.x
  const other = def.between === 'body' ? createBodyUseOther(def) : null
  return {
    ...(other ? { againstBody: true, otherHand: (params: Omit<BodyUseOtherParams, 'time'>) => other({ ...params, time: hand.time }) } : {}),
    def: { id: def.id, duration: def.duration, keys: def.keys.map((key) => ({ t: key.t, position: [...key.position], rotation: [...key.rotation], action: 'none' })) },
    body: def.body,
    intoTheMouth: entersTheMouth(def),
    palms: def.between === 'palms',
    byEdges: def.body === 'two_hands' && def.between === undefined,
    get kept() {
      return root.scale.x / size
    },
    get caught() {
      return handUseCatchAt(def, hand.time)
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

/** How far the fingers of a hand that rubs or scrubs a thing with its palm are closed (0 open, 1 a fist): open, a little curled. */
const OPEN_PALM = 0.25

/** Where a use sends the hands (`usedPoseTargets`): the place and turn of the thing the use takes (its middle, as the use's pose has it), the grip it is held by, which arms take part and which hand holds it. */
export type UsedPose = {
  readonly position: { readonly x: number; readonly y: number; readonly z: number }
  /** The thing's turn at that place. */
  readonly turn: { readonly x: number; readonly y: number; readonly z: number; readonly w: number }
  /** How the hand holds the thing (`gripOfItem` of game-player): the palm goes where this puts the thing at `position`, never at the thing's middle. */
  readonly grip: ItemGrip
  readonly body: HandUseBody | undefined
  readonly hand: 'R' | 'L'
  /** It is worked between both palms (`RoomUsePlayer.palms`): the other hand faces the one that holds it across the thing (game-player `facingHand`), not beside it. */
  readonly palms?: boolean
  /** Where the other hand goes from where the holding one goes (world), for a use that is not `two_hands` (`RoomUsePlayer.otherHand`); null leaves it to the body. */
  readonly other?: (holding: Pose) => Pose | null
  /** What the hands do besides the use (the tool the module lends): the hand the use leaves free keeps it. */
  readonly rest?: HandTargets | null
}

/** The targets of `side` in `targets` (its pose, its grip and, on the right, the trigger finger), for the hand a one-handed use leaves where it was. */
const keptBy = (targets: HandTargets | null | undefined, side: 'R' | 'L'): HandTargets => {
  if (side === 'L') return targets?.L ? { L: targets.L, ...(targets.gripL === undefined ? {} : { gripL: targets.gripL }) } : {}
  if (!targets?.R) return {}
  return { R: targets.R, ...(targets.grip === undefined ? {} : { grip: targets.grip }), ...(targets.fingers === undefined ? {} : { fingers: targets.fingers }) }
}

/**
 * Where the hands go for an item being used before the eye: the hand that holds it on the grip that puts the item at the place the use's pose takes it (`handPoseOnItem`), and with
 * `two_hands` the other one on the item's other side edge, the mirror image of the holding one (`edgeHand`: `grip` is then the edge grip, `edgeGripOf`), or, between the palms,
 * facing it across the item.
 */
export const usedPoseTargets = ({ position, turn, grip, body, hand, palms, other: otherOf, rest }: UsedPose): HandTargets => {
  const item: Pose = { position: [position.x, position.y, position.z], quaternion: [turn.x, turn.y, turn.z, turn.w] }
  const holding = handPoseOnItem(item, grip)
  const holdingPose = { position: [...holding.position] as [number, number, number], quaternion: [...holding.quaternion] as [number, number, number, number] }
  if (body !== 'two_hands') {
    const placed = otherOf?.(holding)
    const otherPose = placed ? { position: [...placed.position] as [number, number, number], quaternion: [...placed.quaternion] as [number, number, number, number] } : null
    if (otherPose) return hand === 'R' ? { R: holdingPose, L: otherPose, grip: grip.grip, gripL: OPEN_PALM } : { L: holdingPose, R: otherPose, gripL: grip.grip, grip: OPEN_PALM }
    return hand === 'R' ? { ...keptBy(rest, 'L'), R: holdingPose, grip: grip.grip } : { ...keptBy(rest, 'R'), L: holdingPose, gripL: grip.grip }
  }
  if (palms) {
    const facing = facingHand(holding, item.position)
    const other = { position: [...facing.position] as [number, number, number], quaternion: [...facing.quaternion] as [number, number, number, number] }
    return hand === 'R' ? { R: holdingPose, L: other, grip: grip.grip, gripL: OPEN_PALM } : { L: holdingPose, R: other, gripL: grip.grip, grip: OPEN_PALM }
  }
  const edge = edgeHand(holding, item)
  const other = { position: [...edge.position] as [number, number, number], quaternion: [...edge.quaternion] as [number, number, number, number] }
  return hand === 'R' ? { R: holdingPose, L: other, grip: grip.grip, gripL: grip.grip } : { L: holdingPose, R: other, gripL: grip.grip, grip: grip.grip }
}

/** `usedPoseTargets` with the item where it is drawn now (`root`): the off hand's thing, which rides the use's pose itself. */
export const usedItemTargets = (root: THREE_NS.Object3D, grip: ItemGrip, use: { readonly body?: HandUseBody | undefined; readonly palms?: boolean | undefined }, hand: 'R' | 'L' = 'R'): HandTargets =>
  usedPoseTargets({ position: root.getWorldPosition(root.position.clone()), turn: root.quaternion, grip, body: use.body, hand, palms: use.palms === true })

/** How far the fingers close with nothing in the hand (0 open, 1 a fist): a cup that holds water. */
const CUPPED_GRIP = 0.35
/** Half the gap between the middles of two palms cupped side by side, metres: the edges of the little fingers meet between them. */
const CUPPED_HALF_GAP = 0.045
/** How far each cupped palm leans in toward the other about the line where the little fingers meet (radians): one bowl, the thumbs high at its sides. */
const CUPPED_ROLL = 0.45
/** How far the fingertips may rise toward the face as the hands come up to the mouth, radians. */
const CUPPED_TILT_MAX = 0.7
/** Half the gap between the middles of two palms rubbed together with nothing between them, metres. */
const PALMS_HALF_GAP = 0.02

/**
 * The hands of a use with nothing in them (water drunk from the cupped hands, the hands washed): where the use's pose would put an item before the eye, the two palms
 * side by side, facing up, the fingers ahead and rising toward the face as the pose lifts; a use worked between the palms (`RoomUsePlayer.palms`, the hands washed with
 * nothing in them) puts them palm to palm instead, turned as its pose turns the hands (game-player `palmsHandTurn`). One hand's frame (`HandPose`: +x to the knuckles, +y the back) serves both,
 * since a left hand is its mirror. With `body` other than `two_hands` the right hand alone. The water the hands caught (`RoomUsePlayer.caught`) goes with them
 * (`HandTargets.water`), for the body to draw on the palms. Its objects are its own and reused, frame after frame.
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
  const roll = new THREE.Quaternion()
  const base = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const across = new THREE.Vector3(1, 0, 0)
  const keyTurn = new THREE.Quaternion()
  const keyEuler = new THREE.Euler()
  const palmsTurn = new THREE.Quaternion(...palmsHandTurn([0, 0, 0, 1]))
  const halfTurnAboutFingers = new THREE.Quaternion(1, 0, 0, 0)
  const back = new THREE.Vector3()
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
    both.water = use.caught ?? 0
    one.water = both.water
    // the pose is in the eye's frame turned by the body's yaw (x to the right, y up, z back toward the eye), as `followHeldTarget` reads it for a held item
    turn.setFromAxisAngle(up, yaw)
    middle.set(pose.position[0], pose.position[1], pose.position[2]).applyQuaternion(turn).add(eye.position)
    if (use.palms === true && use.body === 'two_hands') {
      palm.copy(turn).multiply(keyTurn.setFromEuler(keyEuler.set(pose.rotation[0], pose.rotation[1], pose.rotation[2]))).multiply(palmsTurn)
      back.set(0, 1, 0).applyQuaternion(palm)
      place(right, side.copy(middle).addScaledVector(back, PALMS_HALF_GAP))
      palm.multiply(halfTurnAboutFingers)
      place(left, side.copy(middle).addScaledVector(back, -PALMS_HALF_GAP))
      return both
    }
    palm.copy(turn).multiply(tilt.setFromAxisAngle(across, Math.min(CUPPED_TILT_MAX, Math.abs(pose.rotation[0])))).multiply(cupped)
    if (use.body !== 'two_hands') {
      place(right, middle)
      return one
    }
    // each hand turns about the line where the little fingers meet (`middle`): the right one's little finger is its +z, the left one's (the mirror) its -z
    base.copy(palm)
    palm.copy(base).multiply(roll.setFromAxisAngle(across, -CUPPED_ROLL))
    place(right, side.set(0, 0, -CUPPED_HALF_GAP).applyQuaternion(palm).add(middle))
    palm.copy(base).multiply(roll.setFromAxisAngle(across, CUPPED_ROLL))
    place(left, side.set(0, 0, CUPPED_HALF_GAP).applyQuaternion(palm).add(middle))
    return both
  }
}

/** The hand use an item offers first (a pill, an apple, soap), unless its liquid is what is eaten or drunk: then the liquid's uses alone. */
export const handUsesOf = (item: TestRoomItem | undefined, defs: readonly HandUseDef[]): string[] => {
  const clip = item?.use?.clip
  if (clip === undefined || !defs.some((def) => def.id === clip)) return []
  return item?.fluid?.uses?.some((use) => use === 'eat' || use === 'drink') ? [] : [clip]
}

/** Default fluid uses for a container: only potable liquids (thirst > 0, or empty vessel) offer drink/sip; non-potable liquids (paint, fuel, bleach) only offer pour. */
export const defaultFluidUses = (liquid: string | null | undefined): readonly string[] =>
  !liquid || (LIQUIDS.find((entry) => entry.id === liquid)?.drink?.thirst ?? 0) > 0 ? ['drink', 'sip', 'pour'] : ['pour']

/** How the hand holds the item besides its size (game-player `ItemGripOptions`): upright when it stands on its base, toward its base when it goes into the mouth. */
export const holdOptionsOf = (item: TestRoomItem | undefined, defs: readonly HandUseDef[]): { readonly upright: boolean; readonly intoTheMouth: boolean; readonly supportDistance?: number } => {
  const def = defs.find((candidate) => candidate.id === item?.use?.clip)
  return { upright: item?.upright === true, intoTheMouth: def !== undefined && entersTheMouth(def), ...(item?.supportGripDistance !== undefined ? { supportDistance: item.supportGripDistance } : {}) }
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
