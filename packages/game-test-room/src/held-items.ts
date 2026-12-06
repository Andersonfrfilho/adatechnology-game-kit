/**
 * The thing in the other hand (CLAUDE.md §5, §18; the owner's two hands of 2026-12-01): with a thing already in the working hand, E takes a small one with the free hand,
 * which goes to it and closes on it (the `stow` gesture, seen) and carries it by the side (`oneHandCarryPose`); G throws the thing in the hand that aims (the working one)
 * first and then this one. The room keeps the working hand's thing (`heldPiece`); this keeps the other: its hand on it, the piece riding the hand, its throw and its letting go.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, HostGesture, Vec3 } from '@adatechnology/game-contracts'
import { conjugateQuaternion, edgeGripOf, gripOfItem, itemPoseInHand, multiplyQuaternions } from '@adatechnology/game-player'
import type { BodyHand, ItemGrip, ItemGripOptions, Pose } from '@adatechnology/game-player'

import { hangingCarryPose, oneHandCarryPose } from './carry-poses'
import { aimHeldUse } from './held-follow'
import { usedItemTargets } from './hand-item-use'
import type { RoomUsePlayer } from './hand-item-use'

/** The hand use of a fork or spoon (game-items `eat_with_cutlery`): it eats the food the other hand holds. */
export const CUTLERY_CLIP = 'eat_with_cutlery'

/** How closed the fingers are on a small thing carried in one hand. */
const CARRY_GRIP = 0.85
/** Where the other hand holds its thing before the chest to be eaten from (a plate under the fork), camera space for the left hand; the right is its mirror. */
const BEFORE_CHEST: readonly [number, number, number] = [-0.06, -0.34, -0.4]

/** A piece of the world as this needs it. */
export type OffHandPiece = {
  readonly objectId: string
  readonly root: THREE_NS.Object3D
  readonly mass: number
}

export type OffHandDeps = {
  readonly THREE: typeof THREE_NS
  /** The eye: the hand holds its thing before it while the working hand eats from it (`presenting`). */
  readonly camera: THREE_NS.Object3D
  /** The working hand eats from this hand's thing now (a fork to the plate): the hand brings it before the chest. */
  presenting(): boolean
  /** What the eye aims at that one hand can take now (light and short enough), or null. */
  aimed(): OffHandPiece | null
  /** The size of the piece (m, as the lift measures it): the hand closes on it by the item's grip (`gripOfItem`), as the working hand does. */
  sizeOf(piece: OffHandPiece): readonly number[]
  /** The bar this piece is held by (a bucket's bail, a pan's handle, a glass's stem), in the grip's terms (`ItemGripOptions`), or null: the piece is held by its body. */
  bars?(piece: OffHandPiece): Pick<ItemGripOptions, 'handle' | 'handleDirection' | 'part' | 'sections'> | null
  /** How it is held besides its size: upright when it stands on its base (`TestableItem.upright`), toward its base when it goes into the mouth (`holdOptionsOf`). */
  holdBy?(piece: OffHandPiece): { readonly upright?: boolean; readonly intoTheMouth?: boolean }
  /** The shoulder of a hand, world space; null for a body without one. */
  shoulder(hand: BodyHand): readonly number[] | null
  yaw(): number
  /** The hand the working hand's thing (and the weapon) leaves free: null when both are taken. */
  freeHand(): BodyHand | null
  /** Plays the hand's gesture (`ModuleHost.gesture`); false, and the reason said, when it does not start. */
  gesture(gesture: HostGesture): boolean
  /** The piece starts (`on`) or stops riding a hand: the world stops, or starts again, moving it on its own. */
  hold(piece: OffHandPiece, on: boolean): void
  /** Pushes the piece along `direction` (unit) at `speed` m/s. */
  impulse(piece: OffHandPiece, direction: Vec3, speed: number): void
  action(type: 'grab' | 'throw' | 'drop', piece: OffHandPiece, data: Readonly<Record<string, unknown>>): void
}

export type OffHand = {
  /** The thing held in the other hand, or null. */
  readonly piece: OffHandPiece | null
  readonly hand: BodyHand | null
  /** The piece rides the hand as the arm reached it (not as it was aimed): the grip's place and turn on `reached`, so what is held by a bar never leaves the fist when the wrist cannot follow. */
  seat(reached: HandPose): void
  /** The free hand goes for the piece and it is held once the hand closes on it; false (nothing done, the reason said) with no free hand or the hands busy. */
  take(piece: OffHandPiece): boolean
  /** `take` of what the eye aims at; false with nothing there one hand can take. */
  takeAimed(): boolean
  /** The frame's targets with this hand on its thing (on it where a use carries it, with `use`); the other hand keeps what it had. */
  targets(base: HandTargets | null, use?: RoomUsePlayer | null): HandTargets | null
  /** Moves the piece with its hand, once a frame; with a use of it going on (eating with the left hand, Alt+F), where the use's pose carries it before the eye. */
  follow(use?: RoomUsePlayer | null): void
  /** Throws the piece along `direction` (unit) at `speed` m/s; false with nothing held. */
  throw(direction: Vec3, speed: number): boolean
  /** Lets the piece go where it is. */
  release(): void
}

/** What the hands hold, the working hand's thing (`held`) and this one's together: `both` when they are in the two hands. */
export const heldWith = (held: BodyHand | 'both' | null, other: BodyHand | null): BodyHand | 'both' | null => (other === null ? held : held === null ? other : held === other ? held : 'both')

export function createOffHand(deps: OffHandDeps): OffHand {
  let piece: OffHandPiece | null = null
  let hand: BodyHand | null = null
  let grip: ItemGrip | null = null
  /** The piece's box as it was taken, and how each hand would hold it: a use played by this hand is aimed as the working hand's is. */
  let size: readonly number[] = [0, 0, 0]
  let grips: { R: ItemGrip; L: ItemGrip } | null = null
  /** How each hand holds it by its side edge, for a use that holds it up in both hands (`RoomUsePlayer.byEdges`). */
  let edges: { R: ItemGrip; L: ItemGrip } | null = null
  const box = new deps.THREE.Box3()
  const middle = new deps.THREE.Vector3()
  /** The piece's middle in its own frame, as taken: the grip holds the middle, not the origin (a block of cheese stands on its base). */
  const localMiddle = new deps.THREE.Vector3()
  const offset = new deps.THREE.Vector3()
  /** Puts the piece in the hand at `pose` (`itemPoseInHand`: where its middle goes), its origin off by its middle as it is now (scaled down as it is eaten). */
  const place = (held: OffHandPiece, pose: Pose): void => {
    held.root.quaternion.set(pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3])
    offset.copy(localMiddle).multiply(held.root.scale).applyQuaternion(held.root.quaternion)
    held.root.position.set(pose.position[0] - offset.x, pose.position[1] - offset.y, pose.position[2] - offset.z)
    held.root.updateMatrixWorld(true)
  }
  const point: [number, number, number] = [0, 0, 0]

  const front = new deps.THREE.Vector3()
  const usePosition = new deps.THREE.Vector3()
  const useTarget = new deps.THREE.Quaternion()
  const useGrip = new deps.THREE.Quaternion()
  const usedAt = { position: usePosition, target: useTarget, grip: useGrip }
  const carryPose = (side: BodyHand): ReturnType<typeof oneHandCarryPose> | null => {
    const shoulder = deps.shoulder(side)
    const base = shoulder ? (grip?.hanging ? hangingCarryPose(side, shoulder, deps.yaw()) : oneHandCarryPose(side, shoulder, deps.yaw())) : null
    const yaw = deps.yaw()
    // held by a part it stands on (a glass by its stem): the hand turns so the thing stands, as the working hand does
    const pose = base && grip?.carriedUpright ? { position: base.position, quaternion: multiplyQuaternions([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], conjugateQuaternion(grip.local.quaternion)) } : base
    if (!pose || !deps.presenting()) return pose
    deps.camera.updateMatrixWorld(true)
    deps.camera.localToWorld(front.set(side === 'L' ? BEFORE_CHEST[0] : -BEFORE_CHEST[0], BEFORE_CHEST[1], BEFORE_CHEST[2]))
    return { position: [front.x, front.y, front.z], quaternion: pose.quaternion }
  }
  const letGo = (): OffHandPiece | null => {
    const was = piece
    if (was) deps.hold(was, false)
    piece = null
    hand = null
    grip = null
    grips = null
    edges = null
    return was
  }

  return {
    get piece() {
      return piece
    },
    get hand() {
      return hand
    },
    take(next) {
      if (piece) return false
      const side = deps.freeHand()
      if (!side) return false
      return deps.gesture({
        gesture: 'stow',
        at: () => {
          box.setFromObject(next.root).getCenter(middle)
          point[0] = middle.x
          point[1] = middle.y
          point[2] = middle.z
          return point
        },
        onAct: () => {
          piece = next
          hand = side
          next.root.updateMatrixWorld(true)
          next.root.worldToLocal(box.setFromObject(next.root).getCenter(localMiddle))
          size = [...deps.sizeOf(next)]
          const options = { ...deps.holdBy?.(next), ...(deps.bars?.(next) ?? {}) }
          grips = { R: gripOfItem(size, 'R', options), L: gripOfItem(size, 'L', options) }
          edges = { R: edgeGripOf(size, 'R'), L: edgeGripOf(size, 'L') }
          grip = grips[side]
          deps.hold(next, true)
          deps.action('grab', next, { hand: side, massKg: Math.round(next.mass * 10) / 10 })
        },
      })
    },
    takeAimed() {
      const aimed = piece ? null : deps.aimed()
      return aimed ? this.take(aimed) : false
    },
    targets(base, use) {
      if (use && piece && hand && grip) return { ...(base ?? {}), ...usedItemTargets(piece.root, use.byEdges && edges ? edges[hand] : grip, use, hand) }
      const pose = piece && hand ? carryPose(hand) : null
      if (!pose || !hand) return base
      return hand === 'L' ? { ...(base ?? {}), L: pose, gripL: CARRY_GRIP, slideL: null } : { ...(base ?? {}), R: pose, grip: CARRY_GRIP }
    },
    follow(use) {
      if (use && piece && hand && grips) {
        // the thing being used rides the use's pose before the eye as the working hand's would (its end at the lips for a bite, the mirror image for a left hand)
        const [x = 0, y = 0, z = 0] = size
        const by = use.byEdges && edges ? edges : grips
        aimHeldUse({ THREE: deps.THREE, work: use, hand, isDrink: false, yaw: deps.yaw(), turn: { yaw: 0, tilt: 0 }, camera: deps.camera, grips: { ...by, working: by[hand] }, size: { x, y, z }, tips: [] }, usedAt)
        piece.root.position.copy(usePosition)
        piece.root.quaternion.copy(useTarget)
        piece.root.updateMatrixWorld(true)
        return
      }
      const handPose = piece && hand ? carryPose(hand) : null
      if (!handPose || !piece || !grip) return
      // the piece rides the hand by its grip: the palm under it and its long side along the thumb, as in the working hand (never at the hand's own origin)
      place(piece, itemPoseInHand(handPose, grip))
    },
    seat(reached) {
      if (piece && grip) place(piece, itemPoseInHand(reached, grip))
    },
    throw(direction, speed) {
      const was = letGo()
      if (!was) return false
      deps.impulse(was, direction, speed)
      deps.action('throw', was, { speedMs: speed, massKg: was.mass })
      return true
    },
    release() {
      const was = letGo()
      if (was) deps.action('drop', was, {})
    },
  }
}
