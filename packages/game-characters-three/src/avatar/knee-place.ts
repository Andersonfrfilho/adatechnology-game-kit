import { skeleton as pure } from '@adatechnology/game-characters'

import { isProneMove } from './aim-kneel-moves'
import type { KneelMove } from './aim-kneel-moves'

/**
 * Where a body on one knee is drawn from its player's place. A kneel is posed about the front foot, where the body stood, with the knee half a metre behind it; it turns on the knee. So on the knee the
 * place is the knee: whoever moves the player (`settle`) takes it there as the body goes down and back to the feet as it gets up, and turning moves neither. What the player is not let through the body
 * does not go through either: it is drawn from where the player got to.
 */

/** Round the knee for the parts of the shoes past the joints, metres. */
const SHOES = 0.06

/** Asks the player's place to go by (`dx`, `dz`) on the floor; answers how far it went. */
export type PlaceMove = (dx: number, dz: number) => readonly [number, number]
/** The floor a body needs round its knee to turn on it: where the knee goes, from the body's place in its own frame, and how far its feet reach from there. */
export type KneeRoom = { readonly x: number; readonly z: number; readonly radius: number }

/** `sequence` is the held kneel on the knee of `side`. */
export const kneeRoomOf = (skeleton: pure.Skeleton, compiled: pure.CompiledSequence, side: pure.Side): KneeRoom => {
  const pose = pure.createPose(skeleton), posed = pure.createPosedSkeleton(skeleton)
  pure.samplePose(compiled, 0, pose)
  pure.poseSkeleton(skeleton, pose, posed, false)
  pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, compiled.sequence as pure.ground.GroundAnimation, 0, posed)
  const knee = skeleton.index.get(`knee${side}`)! * 3, x = posed.position[knee]!, z = posed.position[knee + 2]!
  const reaches = ['toesL', 'toesR'].map((id) => skeleton.index.get(id)! * 3).map((at) => Math.hypot(posed.end[at]! - x, posed.end[at + 2]! - z))
  return { x, z, radius: Math.max(...reaches) + SHOES }
}

const smooth = (x: number): number => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}
/** The moves that carry the body from its feet to its knee (or from its belly), and the ones back: over them the body stays where it is and the place goes. */
const TO_KNEE: ReadonlySet<KneelMove> = new Set(['down', 'rise']), FROM_KNEE: ReadonlySet<KneelMove> = new Set(['up', 'lie'])
/** On both feet, or on the belly: the place is the body's own. */
const isOffKnee = (move: KneelMove): boolean => !TO_KNEE.has(move) && !FROM_KNEE.has(move) && (isProneMove(move) || move === 'stoop' || move === 'stooped' || move === 'unstoop')

export type KneePlace = {
  /** From the player's place to the body's, metres, in the body's own frame. */
  readonly x: number
  readonly z: number
  /** One frame: the move played (null: none), how much of it is behind, how far its fade is in, and where its knee is in the pose (the body's own frame). */
  step(move: KneelMove | null, share: number, fade: number, kneeX: number, kneeZ: number): void
  /** The body turns on its planted knee, drawn (`x`, `z`) from its place. */
  turned(x: number, z: number): void
  /** The body is drawn: the place goes after it. `yaw`: the body's. Answers how far it went. */
  settle(yaw: number, move: PlaceMove): readonly [number, number]
  /** Somebody else has the body, from where it is drawn. */
  reset(): void
}

export const createKneePlace = (): KneePlace => {
  /** How much of the way from the feet to the knee the place is, and where the knee was then. */
  let weight = 0, atX = 0, atZ = 0
  /** What a planted knee has the body off that place by: gone with the weight. */
  let offX = 0, offZ = 0
  let x = 0, z = 0, nextX = 0, nextZ = 0
  let isCarrying = false
  const NOWHERE = [0, 0] as const
  return {
    get x() {
      return x
    },
    get z() {
      return z
    },
    step(move, share, fade, kneeX, kneeZ) {
      // not taken by anyone (no one moves this player's place): the body goes there
      if (isCarrying) {
        x = nextX
        z = nextZ
      }
      isCarrying = move !== null && (TO_KNEE.has(move) || FROM_KNEE.has(move))
      const part = smooth(share), into = smooth(fade)
      if (move === null || isOffKnee(move)) weight = Math.min(weight, 1 - into)
      else if (TO_KNEE.has(move)) weight = part
      else if (FROM_KNEE.has(move)) weight = 1 - part
      else weight = Math.max(weight, into)
      if (move !== null) {
        atX = kneeX
        atZ = kneeZ
      }
      nextX = weight * (offX - atX)
      nextZ = weight * (offZ - atZ)
      if (weight === 0) offX = offZ = nextX = nextZ = 0
      if (isCarrying) return
      x = nextX
      z = nextZ
    },
    turned(toX, toZ) {
      offX = toX + atX
      offZ = toZ + atZ
      x = nextX = toX
      z = nextZ = toZ
    },
    settle(yaw, move) {
      if (!isCarrying) return NOWHERE
      const dx = x - nextX, dz = z - nextZ, c = Math.cos(yaw), s = Math.sin(yaw)
      isCarrying = false
      x = nextX
      z = nextZ
      return dx === 0 && dz === 0 ? NOWHERE : move(dx * c + dz * s, dz * c - dx * s)
    },
    reset() {
      weight = atX = atZ = offX = offZ = x = z = nextX = nextZ = 0
      isCarrying = false
    },
  }
}
