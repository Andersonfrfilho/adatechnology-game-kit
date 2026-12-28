import type { skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS } from '../three'

/** Points of what is worn are thinned to one in this, metres. */
const CELL = 0.018
/** An arm this deep in what is worn is let be, metres: cloth and flesh give that much. */
const GIVES = 0.004
/** The room left for a sling that goes down between the arm and the flank, metres. */
const ROOM = 0.012
/** The most an arm is held out, and how finely the angle is looked for, radians. */
const MOST = 0.6
const STEP = 0.05
const HALVINGS = 5
/** The upper arm counts from this share of the way down: over it the arm hangs from the very shoulder what is worn lies on. */
const FROM = 0.35

/** The share of the way from kept clear of what gives to lying on it an arm goes in a second once it only hangs, and back when it has something to do. */
const LIES_IN = 3, LIES_OUT = 12

/** What is worn on a joint, for the arms to hang outside it. A piece an arm presses in says by how much, metres, in `root.userData.gives` (shells in loops on webbing); a stiff one says nothing. */
export type WornOn = { readonly joint: string; readonly root: THREE_NS.Object3D }

/**
 * How far out an arm that hangs free is held by what is worn under it (a plate carrier, a belt of shells, a holster), as the arms of whoever wears it stand: read from the drawn pieces
 * and the arm as it is posed, so one that is clear of them is left alone.
 */
export const createArmsOffWorn = (THREE: typeof THREE_NS, skeleton: pure.Skeleton): { wear(pieces: readonly WornOn[]): void; outward(side: 'R' | 'L', posed: pure.PosedSkeleton, /** The arm only hangs: it presses into what gives. One on its way keeps clear of it. */ isHanging: boolean): number } => {
  const { upperArm, forearm } = skeleton.measures.sections
  const half = ({ breadth, depth }: { readonly breadth: number; readonly depth: number }): number => (breadth + depth) / 4
  const radii = { upper: [half(upperArm.proximal) + ROOM, half(upperArm.distal) + ROOM], fore: [half(forearm.proximal) + ROOM, half(forearm.distal) + ROOM] } as const
  const thorax = skeleton.index.get('thoracic')!
  const joints = { R: ['shoulderR', 'elbowR', 'wristR'].map((id) => skeleton.index.get(id)!), L: ['shoulderL', 'elbowL', 'wristL'].map((id) => skeleton.index.get(id)!) }
  let worn: { readonly joint: number; readonly points: readonly { readonly point: THREE_NS.Vector3; readonly gives: number }[] }[] = []
  let now: THREE_NS.Vector3[] = []
  let count = 0
  /** How far each point of `now` gives way, metres. */
  let given = new Float64Array(0)
  const turn = new THREE.Quaternion(), at = new THREE.Vector3(), axis = new THREE.Vector3(), toSide = new THREE.Vector3()
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), e = new THREE.Vector3(), w = new THREE.Vector3(), way = new THREE.Vector3(), off = new THREE.Vector3()
  const into = (a: THREE_NS.Vector3, b: THREE_NS.Vector3, from: number, [near, far]: readonly [number, number]): number => {
    way.subVectors(b, a)
    const long = way.lengthSq()
    let deepest = 0
    for (let i = 0; i < count; i++) {
      off.subVectors(now[i]!, a)
      const share = off.dot(way) / long
      if (share < from || share > 1) continue
      const radius = near + (far - near) * share
      const gap = off.addScaledVector(way, -share).lengthSq()
      if (gap < radius * radius) deepest = Math.max(deepest, radius - Math.sqrt(gap) - given[i]!)
    }
    return deepest
  }
  /** The deepest the arm is in what is worn, held out by `angle`. */
  const deepAt = (angle: number): number => {
    e.copy(elbow).sub(shoulder).applyAxisAngle(axis, angle).add(shoulder)
    w.copy(wrist).sub(shoulder).applyAxisAngle(axis, angle).add(shoulder)
    return Math.max(into(shoulder, e, FROM, radii.upper), into(e, w, 0, radii.fore))
  }
  return {
    wear(pieces) {
      worn = pieces.map(({ joint, root }) => {
        const node = root.parent
        let on = node
        while (on && on.name !== joint) on = on.parent
        if (!on) throw new Error(`createArmsOffWorn: "${root.name}" is not worn on "${joint}"`)
        on.updateWorldMatrix(true, true)
        const inverse = on.matrixWorld.clone().invert(), matrix = new THREE.Matrix4()
        const points = new Map<string, (typeof worn)[number]['points'][number]>()
        root.traverse((object) => {
          const position = (object as THREE_NS.Mesh).geometry?.getAttribute('position')
          // what lies on the skin is the flank itself to an arm that hangs: it gives the whole way
          const gives = object.userData.isOnSkin ? Infinity : ((root.userData.gives as number | undefined) ?? 0)
          matrix.multiplyMatrices(inverse, object.matrixWorld)
          for (let i = 0; position && i < position.count; i++) {
            const point = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix)
            points.set(`${Math.round(point.x / CELL)},${Math.round(point.y / CELL)},${Math.round(point.z / CELL)}`, { point, gives })
          }
        })
        return { joint: skeleton.index.get(joint)!, points: [...points.values()] }
      })
      now = Array.from({ length: worn.reduce((sum, { points }) => sum + points.length, 0) }, () => new THREE.Vector3())
      given = new Float64Array(now.length)
    },
    outward(side, posed, isHanging) {
      if (!now.length) return 0
      const [s, el, wr] = joints[side] as [number, number, number]
      shoulder.fromArray(posed.position, s * 3)
      elbow.fromArray(posed.position, el * 3)
      wrist.fromArray(posed.position, wr * 3)
      const reach = shoulder.distanceTo(elbow) + elbow.distanceTo(wrist)
      turn.fromArray(posed.orientation, thorax * 4)
      // out to its own side about the way the chest faces: +x is the body's left
      axis.set(0, 0, side === 'L' ? 1 : -1).applyQuaternion(turn)
      toSide.set(side === 'L' ? 1 : -1, 0, 0).applyQuaternion(turn)
      count = 0
      for (const { joint, points } of worn) {
        turn.fromArray(posed.orientation, joint * 4)
        at.fromArray(posed.position, joint * 3)
        for (const { point, gives } of points) {
          const placed = now[count]!.copy(point).applyQuaternion(turn).add(at)
          // the half of the body the arm hangs at, within its reach
          off.subVectors(placed, at)
          if (off.dot(toSide) > 0 && placed.distanceToSquared(shoulder) < reach * reach) given[count++] = isHanging ? gives : 0
        }
      }
      let clear = 0, best = 0, least = deepAt(0)
      if (least <= GIVES) return 0
      for (clear = STEP; clear <= MOST; clear += STEP) {
        const deep = deepAt(clear)
        if (deep < least) {
          least = deep
          best = clear
        }
        if (deep <= GIVES) break
      }
      if (least > GIVES) return best
      let low = clear - STEP, high = clear
      for (let i = 0; i < HALVINGS; i++) {
        const middle = (low + high) / 2
        if (deepAt(middle) > GIVES) low = middle
        else high = middle
      }
      return high
    },
  }
}

type Outward = ReturnType<typeof createArmsOffWorn>['outward']
/** `outward` for the arms of one tool, going from the one answer to the other little by little: both arms gave way at once the frame an action began or ended, up to 12 cm at the hand. */
export const easedOutward = (outward: Outward, elapsed: () => number | undefined): Outward => {
  const lies = { R: NaN, L: NaN }
  return (side, posed, isHanging) => {
    const to = isHanging ? 1 : 0, dt = elapsed() ?? 1 / 60
    const share = Number.isNaN(lies[side]) ? to : lies[side] + Math.max(-dt * LIES_OUT, Math.min(dt * LIES_IN, to - lies[side]))
    lies[side] = share
    const clear = share < 1 ? outward(side, posed, false) : 0, lying = share > 0 ? outward(side, posed, true) : 0
    return clear + (lying - clear) * share * share * (3 - 2 * share)
  }
}
