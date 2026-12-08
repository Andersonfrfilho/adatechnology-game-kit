import type * as THREE_NS from 'three'
import type { HandPose, HostGesture } from '@adatechnology/game-contracts'
import type { LodgedHold } from '@adatechnology/game-destruction'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { ArrowQuiver } from '@adatechnology/game-weapons'

import type { Vec3 } from './types'

/**
 * Arrows taken back (owner, 2026-12-08; CLAUDE.md §18): the aim on an arrow or a loose point within reach, the body goes for it. One lying on the ground is picked up (the body bends
 * down, the hand closes on it: `pick_up`); one stuck in something is pulled out (the other hand braced on the face round it, the working one draws it straight back: `pull_out`).
 * The hand carries it to the quiver on the body and lets go there: it leaves the world (released, CLAUDE.md §8) and goes into the quiver (`ArrowQuiver.put`, with the kink of a
 * bent one; a point is kept apart), and the host counts the round back (`recovered`).
 */

/** What is left of an arrow in the world: a whole or bent arrow, its point alone, or a piece of a broken one (not taken back). */
export interface ArrowLeft {
  readonly model: THREE_NS.Object3D
  readonly axis: THREE_NS.Vector3
  /** Metres from its front end (the model's origin) back along it. */
  readonly length: number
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

export interface ArrowRecoveryDeps {
  readonly THREE: typeof THREE_NS
  /** The things left in the world (the room's list: a taken one leaves it). */
  readonly left: ArrowLeft[]
  readonly quiver: ArrowQuiver
  readonly gesture?: ((gesture: HostGesture) => boolean) | undefined
  readonly quiverAt?: (() => Vec3 | null) | undefined
  readonly recovered?: ((caliberId: string, kind: 'arrow' | 'point') => void) | undefined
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
/** How far beside the shaft the other hand is braced on the face. */
const BRACE_SIDE = 0.14

export function createArrowRecovery(deps: ArrowRecoveryDeps): ArrowRecovery {
  const { THREE, left } = deps
  const back = new THREE.Vector3()
  const hand = new THREE.Matrix4()
  const handAt = new THREE.Vector3()
  const handTurn = new THREE.Quaternion()
  const ONE = new THREE.Vector3(1, 1, 1)
  type Taking = { readonly item: ArrowLeft; local: THREE_NS.Matrix4 | null; readonly at: [number, number, number]; frozen: boolean; layer: number }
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

  /** Where the hand closes on it: a stuck one out of the face, a lying one at its middle. */
  const gripOf = (item: ArrowLeft, out: [number, number, number]): void => {
    backOf(item, back)
    const p = item.model.position
    const k = item.lying ? item.length / 2 : Math.min(item.length, deps.embed + GRIP_OUT)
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

  /** The hand holds it: it leaves the world's list and goes with the hand; null, it is let go into the quiver. */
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
      return
    }
    taking = null
    if (!now.local) return drawWithHand(now, 0)
    discardObject3D(now.item.model)
    const { caliberId, kind, spreadDeg } = now.item
    if (kind === 'point') deps.quiver.putPoint(caliberId)
    else deps.quiver.put(caliberId, spreadDeg)
    deps.recovered?.(caliberId, kind === 'point' ? 'point' : 'arrow')
  }

  return {
    takeAimed(origin, direction, reach) {
      if (taking || !deps.gesture) return false
      const index = aimed(origin, direction, reach)
      if (index < 0) return false
      const item = left[index]!
      const at: [number, number, number] = [0, 0, 0]
      gripOf(item, at)
      const now: Taking = { item, local: null, at, frozen: false, layer: 0 }
      taking = now
      // seen with the hand that goes for it from the start: the open hand over it covers it no more than it does
      drawWithHand(now, deps.handLayer?.() ?? 0)
      const quiver = deps.quiverAt
      const brace = item.lying ? null : braceOf(item)
      const started = deps.gesture({
        gesture: item.lying ? 'pick_up' : 'pull_out',
        // the point is asked every frame: it follows the arrow until the hand has it, then stays where the hand took it
        at: () => {
          if (!now.frozen) gripOf(item, at)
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
        ...(brace ? { brace: () => brace } : {}),
        ...(quiver ? { carryTo: () => quiver() ?? at } : {}),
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
