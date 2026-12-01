/**
 * The thing in the other hand (CLAUDE.md §5, §18; the owner's two hands of 2026-12-01): with a thing already in the working hand, E takes a small one with the free hand,
 * which goes to it and closes on it (the `stow` gesture, seen) and carries it by the side (`oneHandCarryPose`); G throws the thing in the hand that aims (the working one)
 * first and then this one. The room keeps the working hand's thing (`heldPiece`); this keeps the other: its hand on it, the piece riding the hand, its throw and its letting go.
 */
import type * as THREE_NS from 'three'
import type { HandTargets, HostGesture, Vec3 } from '@adatechnology/game-contracts'
import type { BodyHand } from '@adatechnology/game-player'

import { oneHandCarryPose } from './carry-poses'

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
  /** The free hand goes for the piece and it is held once the hand closes on it; false (nothing done, the reason said) with no free hand or the hands busy. */
  take(piece: OffHandPiece): boolean
  /** `take` of what the eye aims at; false with nothing there one hand can take. */
  takeAimed(): boolean
  /** The frame's targets with this hand on its thing; the other hand keeps what it had. */
  targets(base: HandTargets | null): HandTargets | null
  /** Moves the piece with its hand, once a frame. */
  follow(): void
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
  const box = new deps.THREE.Box3()
  const middle = new deps.THREE.Vector3()
  const point: [number, number, number] = [0, 0, 0]

  const front = new deps.THREE.Vector3()
  const carryPose = (side: BodyHand): ReturnType<typeof oneHandCarryPose> | null => {
    const shoulder = deps.shoulder(side)
    const pose = shoulder ? oneHandCarryPose(side, shoulder, deps.yaw()) : null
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
          deps.hold(next, true)
          deps.action('grab', next, { hand: side, massKg: Math.round(next.mass * 10) / 10 })
        },
      })
    },
    takeAimed() {
      const aimed = piece ? null : deps.aimed()
      return aimed ? this.take(aimed) : false
    },
    targets(base) {
      const pose = piece && hand ? carryPose(hand) : null
      if (!pose || !hand) return base
      return hand === 'L' ? { ...(base ?? {}), L: pose, gripL: CARRY_GRIP, slideL: null } : { ...(base ?? {}), R: pose, grip: CARRY_GRIP }
    },
    follow() {
      const pose = piece && hand ? carryPose(hand) : null
      if (!pose || !piece) return
      piece.root.position.set(pose.position[0], pose.position[1], pose.position[2])
      piece.root.quaternion.set(pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3])
      piece.root.updateMatrixWorld(true)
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
