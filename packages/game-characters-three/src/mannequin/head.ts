import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'
import type { MannequinKit, V3 } from './kit'
import { smooth } from './loft'
import type { Ring } from './loft'

/** Where a hair strand roots on the head, in the head joint's frame: the simulated chain of the hair comes later and hangs from these. */
export type HairAnchor = { readonly id: string; readonly position: readonly [number, number, number]; readonly normal: readonly [number, number, number] }

/** What the head is drawn from, all in the head joint's frame (metres): the eye of the skeleton and the chin point of the jaw. */
export type FaceInput = {
  readonly measures: pure.BodyMeasures
  readonly eye: { readonly x: number; readonly y: number; readonly z: number; readonly radius: number }
  readonly chin: V3
}

const STRANDS_RINGS = 3
const STRANDS_AROUND = 10
const TAU = Math.PI * 2

/**
 * Ratios of the drawing, not anatomy: how far the lower face narrows, how deep the eye sits in the face plane, how big the chin plate is. The sizes themselves (breadth,
 * length, height of the head, the eye and the chin point) come from the measures and the skeleton.
 */
const JAW_NARROWING = 0.28
const EYE_PROUD = 0.7
const CHIN_BREADTH = 0.4
const MOUTH_ABOVE_CHIN = 0.3
const NAPE_DRAW_IN = 0.75

/**
 * The profile of the head, one function of height: an ellipsoid of the head's breadth x length x height, with the face flattened to a plane in front of the eyes, a lower
 * face that narrows to a chin plate, and the mouth line where the cranium ends and the jaw (which hinges at the jaw joint) begins.
 */
export const createFace = (input: FaceInput) => {
  const { measures: m, eye, chin } = input
  const top = m.headAboveJoint
  const height = m.headHeight
  const semiH = height / 2
  const bottom = top - height
  const cy = top - semiH
  const semiB = m.headBreadth / 2
  const semiL = m.headDepth / 2
  const R = eye.radius
  const facePlane = eye.z + EYE_PROUD * R
  const e = (y: number): number => Math.sqrt(Math.max(0, 1 - ((y - cy) / semiH) ** 2))
  const taper = (y: number): number => 1 - JAW_NARROWING * Math.min(1, Math.max(0, (cy - y) / semiH)) ** 1.5
  const yBrow = eye.y + 2.5 * R
  const yEyeTop = eye.y + 0.6 * R
  const yMouth = bottom + (eye.y - bottom) * MOUTH_ABOVE_CHIN
  const front = (y: number): number => {
    const ellipsoid = semiL * e(y)
    return y >= yBrow ? ellipsoid : ellipsoid + (facePlane - ellipsoid) * smooth((yBrow - y) / (yBrow - yEyeTop))
  }
  /** The back of the head holds the ellipsoid down to the eyes, then draws in toward the neck. */
  const yNape = eye.y + 0.5 * R
  const back = (y: number): number => -semiL * e(y) * (1 - NAPE_DRAW_IN * smooth((yNape - y) / (yNape - yMouth)))
  const ringAt = (y: number, station?: string): Ring => ({ y, breadth: 2 * semiB * e(y) * taper(y), depth: front(y) - back(y), cz: (front(y) + back(y)) / 2, station })

  /** The cranium: the top of the ellipsoid down to the mouth line, the face in front flat from the brows to the mouth. */
  const craniumRings = (): Ring[] => {
    const phiMouth = Math.acos(Math.max(-1, Math.min(1, (yMouth - cy) / semiH)))
    const ys = new Set<number>([yBrow, yEyeTop, eye.y, yMouth])
    const steps = 14
    for (let k = 0; k <= steps; k++) ys.add(cy + semiH * Math.cos(0.14 + ((phiMouth - 0.14) * k) / steps))
    const sorted = [...ys].sort((a, b) => b - a).filter((y, i, all) => i === 0 || all[i - 1]! - y > 1e-5)
    return sorted.map((y) => ringAt(y))
  }
  /** The jaw: from the mouth line (the cranium's last ring) down to the chin plate, forward to the chin point of the skeleton. */
  const jawRings = (): Ring[] => {
    const start = ringAt(yMouth)
    const breadthChin = CHIN_BREADTH * m.headBreadth
    const backChin = -0.12 * semiL
    return [0, 0.18, 0.36, 0.54, 0.72, 0.86, 0.95, 1].map((u) => {
      if (u === 0) return start
      const s = smooth(u)
      const round = 1 - 0.4 * smooth((u - 0.86) / 0.14)
      const f = facePlane + (chin[2] - facePlane) * s
      const b = back(yMouth) + (backChin - back(yMouth)) * s
      const breadth = (start.breadth + (breadthChin - start.breadth) * s) * round
      const depth = (f - b) * round
      return { y: yMouth + (bottom - yMouth) * u, breadth, depth, cz: (f + b) / 2 }
    })
  }

  const hairAnchors = (): HairAnchor[] => {
    const anchors: HairAnchor[] = []
    for (let ring = 0; ring < STRANDS_RINGS; ring++) {
      const theta = ((ring + 1) / (STRANDS_RINGS + 1)) * (Math.PI / 2)
      for (let k = 0; k < STRANDS_AROUND; k++) {
        const phi = (k / STRANDS_AROUND) * TAU
        const n: V3 = [(Math.sin(theta) * Math.sin(phi)) / semiB, Math.cos(theta) / semiH, (Math.sin(theta) * Math.cos(phi)) / semiL]
        const nl = Math.hypot(...n)
        anchors.push({
          id: `hair${ring}-${k}`,
          position: [semiB * Math.sin(theta) * Math.sin(phi), cy + semiH * Math.cos(theta), semiL * Math.sin(theta) * Math.cos(phi)],
          normal: [n[0] / nl, n[1] / nl, n[2] / nl],
        })
      }
    }
    return anchors
  }

  /** Draws the cranium, brows, nose, upper lip and ears under the head node; returns the eyelid groups. */
  const drawHead = (THREE: Three, kit: MannequinKit, node: THREE_NS.Object3D, eyeSides: readonly { x: number; name: string }[]): THREE_NS.Group[] => {
    kit.skin(node, craniumRings(), 'face', { start: true, end: 'dark', name: 'cranium' })
    const lids: THREE_NS.Group[] = []
    for (const side of eyeSides) {
      const browY = eye.y + 1.9 * R
      kit.ellipsoid(node, [side.x, browY, front(browY) + 0.1 * R], [1.25 * R, 0.2 * R, 0.35 * R], 'hair', 'brow')
      // the eyelid: a front hemisphere over the eyeball, turned up and back when open (see setEyelids)
      const lid = new THREE.Group()
      lid.name = `lid${side.name}`
      lid.position.set(side.x, eye.y, eye.z)
      const shell = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 14, 10, 0, TAU, 0, Math.PI / 2), kit.material('lid'))
      shell.rotation.x = Math.PI / 2
      lid.add(shell)
      node.add(lid)
      lids.push(lid)
      const earSemi: V3 = [0.022 * height, 0.136 * height, 0.077 * height]
      const sign = side.x >= 0 ? 1 : -1
      kit.ellipsoid(node, [sign * (semiB + 0.2 * earSemi[0]), cy - 0.02 * height, -0.07 * height], earSemi, 'face', 'ear')
    }
    const noseTip = eye.y - (eye.y - yMouth) * 0.5
    const noseTop = eye.y + 0.3 * R
    kit.ellipsoid(node, [0, (noseTop + noseTip) / 2, facePlane + 0.35 * R], [0.55 * R, (noseTop - noseTip) / 2 + 0.3 * R, 0.95 * R], 'face', 'nose-bridge')
    kit.ellipsoid(node, [0, noseTip, facePlane + 1.35 * R], [0.85 * R, 0.7 * R, 0.9 * R], 'face', 'nose-tip')
    for (const sign of [1, -1]) kit.ellipsoid(node, [sign * 0.75 * R, noseTip + 0.1 * R, facePlane + 0.5 * R], [0.5 * R, 0.55 * R, 0.7 * R], 'face', 'nose-wing')
    kit.ellipsoid(node, [0, yMouth + 0.32 * R, facePlane + 0.1 * R], [1.7 * R, 0.32 * R, 0.6 * R], 'lid', 'lip-upper')
    return lids
  }
  /** The jaw under its node: the lower face and the lower lip. */
  const drawJaw = (kit: MannequinKit, node: THREE_NS.Object3D): void => {
    kit.skin(node, jawRings(), 'face', { start: 'dark', end: true, name: 'jaw' })
    kit.ellipsoid(node, [0, yMouth - 0.36 * R, facePlane + 0.1 * R], [1.5 * R, 0.36 * R, 0.6 * R], 'lid', 'lip-lower')
  }

  return { cy, semi: [semiB, semiH, semiL] as V3, cz: 0, facePlane, yMouth, front, drawHead, drawJaw, hairAnchors: hairAnchors() }
}
export type Face = ReturnType<typeof createFace>
