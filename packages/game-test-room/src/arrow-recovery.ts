import type * as THREE_NS from 'three'
import { HAND_FIST } from '@adatechnology/game-contracts'
import type { HandPose, HostGesture } from '@adatechnology/game-contracts'
import type { LodgedHold } from '@adatechnology/game-destruction'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { ArrowQuiver } from '@adatechnology/game-weapons'

import type { Vec3 } from './types'

/**
 * Arrows taken back (owner, 2026-12-08; CLAUDE.md §18): the aim on an arrow or a loose point within reach, the body goes for it. One lying on the ground is picked up (the body bends
 * down, the hand closes on it: `pick_up`); one stuck in something is pulled out (the other hand braced on the face round it, the working one draws it straight back: `pull_out`).
 * The hand carries it to the quiver on the body and lets go there: it leaves the world (released, CLAUDE.md §8) and goes into the quiver (`ArrowQuiver.put`, with the kink of a
 * bent one; a point is kept apart), and the host counts the round back (`recovered`). With the bow of its calibre empty (`nockAt`), the hand takes it to the string instead and the
 * host nocks it there (`recovered` with `nocked`): it is still the next one loosed, so it goes on top of the quiver's count all the same.
 */

/** What is left of an arrow in the world: a whole or bent arrow, its point alone, or a piece of a broken one (not taken back). */
export interface ArrowLeft {
  readonly model: THREE_NS.Object3D
  readonly axis: THREE_NS.Vector3
  /** Metres from its front end (the model's origin) back along it. */
  readonly length: number
  /** Metres from its front end back to its nock, where a string takes it (`ProjectileModel.nock`); absent, `length`. */
  readonly nock?: number | undefined
  readonly caliberId: string
  readonly kind: 'arrow' | 'point' | 'piece'
  /** Extra half-angle a bent arrow is thrown off by (0 straight). */
  readonly spreadDeg: number
  /** What holds it (a lodged one) or bears it (one lying on a part). */
  readonly hold?: LodgedHold | undefined
  /** It lies loose (on the ground or on something), as against stuck in what it struck. */
  readonly lying: boolean
  /** The root it moves with and its pose in the root's frame (`seen`: the root's last pose it was put at). */
  follow: { readonly root: THREE_NS.Object3D; readonly local: THREE_NS.Matrix4; readonly seen: THREE_NS.Matrix4 } | null
}

/** The string of an empty bow, where a taken arrow is nocked: the nock (`MuzzlePose.loadAt`, in the space the hands are drawn in) and the way an arrow on it points. */
export interface NockPoint {
  readonly at: Vec3
  readonly along: Vec3
}

export interface ArrowRecoveryDeps {
  readonly THREE: typeof THREE_NS
  /** The things left in the world (the room's list: a taken one leaves it). */
  readonly left: ArrowLeft[]
  readonly quiver: ArrowQuiver
  readonly gesture?: ((gesture: HostGesture) => boolean) | undefined
  readonly quiverAt?: (() => Vec3 | null) | undefined
  /** Where the string of the empty bow of the calibre is now (`NockPoint`); null when no bow of it is empty in the hands: the arrow goes to the quiver. */
  readonly nockAt?: ((caliberId: string) => NockPoint | null) | undefined
  /** It was taken back: into the quiver, or (`nocked`, an arrow while `nockAt` had a string for it) to be nocked on the empty bow. */
  readonly recovered?: ((caliberId: string, kind: 'arrow' | 'point', nocked: boolean) => void) | undefined
  /**
   * The layer the hand is drawn on (the first-person layer in the first person, drawn over the world with the depth cleared): what the hand carries is drawn on it too, or the
   * hand covers it. Absent, the world's (0).
   */
  readonly handLayer?: (() => number) | undefined
  /** How far a lodged one is drawn into the face, metres. */
  readonly embed: number
}

export interface ArrowRecovery {
  takeAimed(origin: Vec3, direction: Vec3, reach: number): boolean
  /** Drops the one being taken (the room cleared). */
  clear(): void
}

/** How near the aim passes to a shaft for it to be the one aimed at, metres. */
const AIM_SLACK = 0.08
/** Where the hand closes on a stuck shaft: this far out of the face. */
const GRIP_OUT = 0.1
/**
 * Where the hand closes on an arrow it takes to the string of an empty bow: this far ahead of its nock, the fist just ahead of the fletching (to 0.095 m from the nock, `buildArrow` in
 * game-weapons-three's `models/bow.ts`: a fist on the vanes stays open on them) and behind the bow's grip (the brace height, 0.18 m).
 */
const NOCK_HOLD = 0.14
/** How far beside the shaft the other hand is braced on the face. */
const BRACE_SIDE = 0.14
/** The hand this near (metres) where it puts an arrow on the string, the arrow turns onto the string's line, its nock onto the string; all the way at `NOCK_SNAP`. */
const NOCK_BLEND = 0.05
const NOCK_SNAP = 0.005

const smooth = (x: number): number => x * x * (3 - 2 * x)

export function createArrowRecovery(deps: ArrowRecoveryDeps): ArrowRecovery {
  const { THREE, left } = deps
  const back = new THREE.Vector3()
  const hand = new THREE.Matrix4()
  const handAt = new THREE.Vector3()
  const handTurn = new THREE.Quaternion()
  const ONE = new THREE.Vector3(1, 1, 1)
  // the arrow going onto a string: written in place every frame (CLAUDE.md §15)
  const nockHand: [number, number, number] = [0, 0, 0]
  const shaftLine: [number, number, number] = [0, 0, 0]
  const nockWay: [number, number, number] = [0, 0, 0]
  const along = new THREE.Vector3()
  const forward = new THREE.Vector3()
  const front = new THREE.Vector3()
  const hollowAt = new THREE.Vector3()
  const onString = new THREE.Quaternion()
  /** `grip`: how far back from its front end the hand closes on it, metres. */
  type Taking = { readonly item: ArrowLeft; local: THREE_NS.Matrix4 | null; readonly at: [number, number, number]; frozen: boolean; layer: number; readonly grip: number }
  let taking: Taking | null = null
  let layerNow = 0
  // the world's layer always, the hand's too: drawn with the hand, the hand covers it only where it is in front of it
  const onLayer = (node: THREE_NS.Object3D): void => {
    node.layers.set(0)
    if (layerNow !== 0) node.layers.enable(layerNow)
  }
  const drawWithHand = (now: Taking, layer: number): void => {
    if (now.layer === layer) return
    layerNow = layer
    now.item.model.traverse(onLayer)
    now.layer = layer
  }

  /** Unit vector from its front end back along it, into `out`. */
  const backOf = (item: ArrowLeft, out: THREE_NS.Vector3): THREE_NS.Vector3 => out.copy(item.axis).applyQuaternion(item.model.quaternion).negate()

  /** The one the aim passes nearest to its shaft within reach, the nearest along the aim first; -1 for none. */
  const aimed = (origin: Vec3, direction: Vec3, reach: number): number => {
    let best = -1
    let bestAlong = Infinity
    for (let index = 0; index < left.length; index++) {
      const item = left[index]!
      if (item.kind === 'piece') continue
      backOf(item, back)
      const p = item.model.position
      // the closest points of the aim's ray and the shaft's segment
      const wx = origin[0] - p.x
      const wy = origin[1] - p.y
      const wz = origin[2] - p.z
      const b = direction[0] * back.x + direction[1] * back.y + direction[2] * back.z
      const d = direction[0] * wx + direction[1] * wy + direction[2] * wz
      const e = back.x * wx + back.y * wy + back.z * wz
      const denominator = 1 - b * b
      let s = denominator > 1e-9 ? (b * e - d) / denominator : -d
      let t = Math.min(item.length, Math.max(0, b * s + e))
      s = Math.max(0, t * b - d)
      t = Math.min(item.length, Math.max(0, b * s + e))
      const gap = Math.hypot(wx + direction[0] * s - back.x * t, wy + direction[1] * s - back.y * t, wz + direction[2] * s - back.z * t)
      if (gap > AIM_SLACK || s > reach || s >= bestAlong) continue
      best = index
      bestAlong = s
    }
    return best
  }

  /**
   * How far back from its front end the hand closes on it: a stuck one out of the face, a lying one at its middle; one going to the string of an empty bow near its nock (`NOCK_HOLD`),
   * where a fist at its middle would lie past the bow's grip and out of the arm's reach.
   */
  const gripAlong = (item: ArrowLeft): number =>
    item.kind === 'arrow' && deps.nockAt?.(item.caliberId) ? Math.max(0, (item.nock ?? item.length) - NOCK_HOLD) : item.lying ? item.length / 2 : Math.min(item.length, deps.embed + GRIP_OUT)

  /** Where the hand closes on it, `k` back from its front end. */
  const gripOf = (item: ArrowLeft, k: number, out: [number, number, number]): void => {
    backOf(item, back)
    const p = item.model.position
    out[0] = p.x + back.x * k
    out[1] = p.y + back.y * k
    out[2] = p.z + back.z * k
  }

  /** The face beside a stuck shaft, where the other hand is braced. */
  const braceOf = (item: ArrowLeft): Vec3 => {
    backOf(item, back)
    const p = item.model.position
    const side = new THREE.Vector3().crossVectors(back, new THREE.Vector3(0, 1, 0))
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize().multiplyScalar(BRACE_SIDE)
    return [p.x + back.x * deps.embed + side.x, p.y + back.y * deps.embed + side.y + 0.05, p.z + back.z * deps.embed + side.z]
  }

  /** The string an arrow being taken goes to (an empty bow of its calibre), or null. */
  const nockFor = (now: Taking): NockPoint | null => (now.item.kind === 'arrow' ? (deps.nockAt?.(now.item.caliberId) ?? null) : null)

  /** Where the hand holds the arrow (the hollow of its fist) when it lies nocked on `nock`: on the string's line, its grip that far ahead of the nock. */
  const handOnString = (now: Taking, nock: NockPoint): Vec3 => {
    const ahead = (now.item.nock ?? now.item.length) - now.grip
    nockHand[0] = nock.at[0] + nock.along[0] * ahead
    nockHand[1] = nock.at[1] + nock.along[1] * ahead
    nockHand[2] = nock.at[2] + nock.along[2] * ahead
    return nockHand
  }

  /** As the hand comes to the string, the arrow turns from where the hand holds it onto the string: nocked once the hand is there (no jump when the bow's own arrow takes its place). */
  const ontoString = (now: Taking, nock: NockPoint): void => {
    const to = handOnString(now, nock)
    // the hollow of the fist, where the shaft runs: the hand's pose is its palm's middle
    hollowAt.set(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(handTurn).add(handAt)
    const d = Math.hypot(hollowAt.x - to[0], hollowAt.y - to[1], hollowAt.z - to[2])
    if (d >= NOCK_BLEND) return
    const w = d <= NOCK_SNAP ? 1 : smooth((NOCK_BLEND - d) / (NOCK_BLEND - NOCK_SNAP))
    const model = now.item.model
    along.set(...nock.along).normalize()
    forward.copy(now.item.axis).applyQuaternion(model.quaternion).normalize()
    onString.setFromUnitVectors(forward, along).multiply(model.quaternion)
    model.quaternion.rotateTowards(onString, model.quaternion.angleTo(onString) * w)
    front.set(...nock.at).addScaledVector(along, now.item.nock ?? now.item.length)
    model.position.lerp(front, w)
  }

  /** The hand holds it: it leaves the world's list and goes with the hand; null, it is let go into the quiver (or onto the string of the empty bow). */
  const carry = (pose: HandPose | null): void => {
    const now = taking
    if (!now) return
    hand.compose(handAt.set(...(pose?.position ?? [0, 0, 0])), handTurn.set(...(pose?.quaternion ?? [0, 0, 0, 1])), ONE)
    if (pose && !now.local) {
      const index = left.indexOf(now.item)
      if (index < 0) {
        taking = null
        return
      }
      left.splice(index, 1)
      now.frozen = true
      now.item.model.updateMatrix()
      now.local = hand.clone().invert().multiply(now.item.model.matrix)
    }
    if (pose && now.local) {
      drawWithHand(now, deps.handLayer?.() ?? 0)
      now.item.model.matrix.multiplyMatrices(hand, now.local).decompose(now.item.model.position, now.item.model.quaternion, now.item.model.scale)
      const nock = nockFor(now)
      if (nock) ontoString(now, nock)
      return
    }
    taking = null
    if (!now.local) return drawWithHand(now, 0)
    discardObject3D(now.item.model)
    const { caliberId, kind, spreadDeg } = now.item
    if (kind === 'point') deps.quiver.putPoint(caliberId)
    else deps.quiver.put(caliberId, spreadDeg)
    deps.recovered?.(caliberId, kind === 'point' ? 'point' : 'arrow', nockFor(now) !== null)
  }

  return {
    takeAimed(origin, direction, reach) {
      if (taking || !deps.gesture) return false
      const index = aimed(origin, direction, reach)
      if (index < 0) return false
      const item = left[index]!
      const at: [number, number, number] = [0, 0, 0]
      const now: Taking = { item, local: null, at, frozen: false, layer: 0, grip: gripAlong(item) }
      gripOf(item, now.grip, at)
      taking = now
      // seen with the hand that goes for it from the start: the open hand over it covers it no more than it does
      drawWithHand(now, deps.handLayer?.() ?? 0)
      const quiver = deps.quiverAt
      const brace = item.lying ? null : braceOf(item)
      const started = deps.gesture({
        gesture: item.lying ? 'pick_up' : 'pull_out',
        // the point is asked every frame: it follows the arrow until the hand has it, then stays where the hand took it
        at: () => {
          if (!now.frozen) gripOf(item, now.grip, at)
          return at
        },
        // a body without arms takes it at once: it goes straight into the quiver
        onAct: () => {
          if (taking !== now || now.local) return
          const index = left.indexOf(item)
          if (index >= 0) left.splice(index, 1)
          now.local = new THREE.Matrix4()
          carry(null)
        },
        carry,
        // the hand closes round the shaft, the shaft through its fist, and its fingers on it
        shaft: () => {
          backOf(item, back)
          shaftLine[0] = back.x
          shaftLine[1] = back.y
          shaftLine[2] = back.z
          return shaftLine
        },
        // from the act's start (the hand on it, before it leaves where it lay): the fingers close on it as the hand takes it
        held: () => (taking === now ? item.model : null),
        // onto the string of an empty bow, the fist round the string's line, turned so the point comes out ahead
        carryAlong: () => {
          const nock = nockFor(now)
          if (!nock || !now.local) return null
          const way = forward.copy(item.axis).transformDirection(now.local).z < 0 ? -1 : 1
          nockWay[0] = nock.along[0] * way
          nockWay[1] = nock.along[1] * way
          nockWay[2] = nock.along[2] * way
          return nockWay
        },
        ...(brace ? { brace: () => brace } : {}),
        // an arrow for an empty bow goes to its string, else into the quiver
        ...(quiver || deps.nockAt
          ? {
              carryTo: () => {
                const nock = nockFor(now)
                return nock ? handOnString(now, nock) : (quiver?.() ?? at)
              },
            }
          : {}),
      })
      if (!started && taking === now) {
        taking = null
        drawWithHand(now, 0)
      }
      return started
    },
    clear() {
      if (taking?.local) discardObject3D(taking.item.model)
      taking = null
    },
  }
}
