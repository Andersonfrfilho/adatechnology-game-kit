import { skeleton as pure } from '@adatechnology/game-characters'
import type { skinning } from '@adatechnology/game-characters'
import type { Vec3 } from '@adatechnology/game-contracts'
import { LIMB_CUT_BITS, MISSING } from '@adatechnology/game-crowd'

import type { CrowdBody, MannequinCrowd } from '../mannequin-gpu/crowd'
import { SHOW_ONLY_PARTS } from '../mannequin-gpu/batch'
import type { Three } from '../three'

/** Design values, no source: how long a limb on the floor lasts, how long it takes to sink and how deep, how fast it flies off and how long it takes to lie flat. */
const LASTS = 25
const SINKS = 4
const SINK_DEPTH = 0.25
const FLING = 0.9
const LIES_AFTER = 0.55
const REST_HEIGHT = 0.06
/** A side of the chest lies on its back: how high its shoulder is then, and how much its arm slopes down from it to the floor. */
const SIDE_LIES = { height: 0.095, slope: 0.09 } as const

/** Each limb's bits from the whole of it down (an arm's from its side of the chest), and for each what it turns about as it falls and what it points along. */
const LIMBS = [
  { bits: [MISSING.SIDE_L, ...LIMB_CUT_BITS[2]], along: [['shoulderL', 'wristL'], ['shoulderL', 'wristL'], ['elbowL', 'wristL'], ['wristL', 'middleMCPL']] },
  { bits: [MISSING.SIDE_R, ...LIMB_CUT_BITS[3]], along: [['shoulderR', 'wristR'], ['shoulderR', 'wristR'], ['elbowR', 'wristR'], ['wristR', 'middleMCPR']] },
  { bits: LIMB_CUT_BITS[4], along: [['kneeL', 'ankleL'], ['kneeL', 'ankleL'], ['ankleL', 'toesL']] },
  { bits: LIMB_CUT_BITS[5], along: [['kneeR', 'ankleR'], ['kneeR', 'ankleR'], ['ankleR', 'toesR']] },
] as const

const SIDES = MISSING.SIDE_L | MISSING.SIDE_R

type Part = { skeleton: pure.Skeleton; body: CrowdBody; flag: number; age: number; place: skinning.BodyPlace; from: pure.MixablePose; drawn: pure.MixablePose; pivot: number; end: number; /** The joint of the chest, of a side of it, which side that is, and the lengths of its arm. */ chest: number | null; side: 1 | -1; loose: readonly Length[] }
/** A length of an arm, from its joint to the next, and the joints that go with it. */
type Length = { readonly root: number; readonly end: number; readonly moved: readonly number[] }
const lengthOf = ({ index, parent, count }: pure.Skeleton, from: string, to: string): Length => {
  const root = index.get(from)!
  const moved = [root]
  for (let j = root + 1; j < count; j++) if (moved.includes(parent[j]!)) moved.push(j)
  return { root, end: index.get(to)!, moved }
}

export type SeveredParts = {
  /** The limbs `lost` since the last frame leave the body from the pose it showed, each without what it `had` lost before. */
  /** Answers where the torn end of each is as it falls and lies there (null once it is gone). */
  sever(skeleton: pure.Skeleton, look: Parameters<MannequinCrowd['add']>[1], pose: pure.MixablePose, place: skinning.BodyPlace, lost: number, had: number): readonly (() => Vec3 | null)[]
  /** `drawEnd`: the flesh at the torn end of a part, in its pose. */
  update(dt: number, drawEnd?: (skeleton: pure.Skeleton, pose: pure.MixablePose, place: skinning.BodyPlace, flag: number) => void): void
}

export const createSeveredParts = (THREE: Three, gpu: MannequinCrowd, capacity: number): SeveredParts => {
  const parts: Part[] = []
  const pivot = new THREE.Vector3(), point = new THREE.Vector3(), along = new THREE.Vector3(), flat = new THREE.Vector3()
  const front = new THREE.Vector3(), across = new THREE.Vector3(), was = new THREE.Matrix4(), lies = new THREE.Matrix4()
  const full = new THREE.Quaternion(), turn = new THREE.Quaternion(), joint = new THREE.Quaternion()
  return {
    sever(skeleton, look, pose, place, lost, had) {
      const torn: (() => Vec3 | null)[] = []
      for (const { bits, along: ends } of LIMBS) {
        const highest = bits.findIndex((bit) => lost & bit)
        if (highest < 0) continue
        const [root, end] = ends[highest]!
        const flag = bits[highest]! | bits.reduce((sum, bit, n) => (n > highest ? sum | (had & bit) : sum), 0)
        const body = gpu.add(skeleton, look, capacity)
        if (!body) continue
        const part: Part = { skeleton, body, flag, age: 0, place: { ...place }, from: copyOf(pose), drawn: copyOf(pose), pivot: skeleton.index.get(root)!, end: skeleton.index.get(end)!, chest: flag & SIDES ? skeleton.index.get('thoracic')! : null, side: flag & MISSING.SIDE_R ? -1 : 1, loose: flag & MISSING.SIDE_L ? [lengthOf(skeleton, 'shoulderL', 'elbowL'), lengthOf(skeleton, 'elbowL', 'wristL')] : flag & MISSING.SIDE_R ? [lengthOf(skeleton, 'shoulderR', 'elbowR'), lengthOf(skeleton, 'elbowR', 'wristR')] : [] }
        parts.push(part)
        torn.push(() => {
          if (!parts.includes(part)) return null
          const { drawn, place: at, pivot: from } = part
          const [x, y, z] = [drawn.position[from * 3]!, drawn.position[from * 3 + 1]!, drawn.position[from * 3 + 2]!]
          const [c, s] = [Math.cos(at.yaw), Math.sin(at.yaw)]
          return [at.x + c * x + s * z, (at.y ?? 0) + y, at.z - s * x + c * z]
        })
      }
      return torn
    },
    update(dt, drawEnd) {
      for (let n = parts.length - 1; n >= 0; n--) {
        const part = parts[n]!
        part.age += dt
        if (part.age > LASTS + SINKS) {
          gpu.remove(part.body)
          parts.splice(n, 1)
          continue
        }
        const { from, drawn } = part
        pivot.fromArray(from.position, part.pivot * 3)
        along.fromArray(from.position, part.end * 3).sub(pivot).normalize()
        // lies flat pointing away from the side it came off
        const side = pivot.x >= 0 ? 1 : -1
        flat.set(side * 0.8, 0, 0.6).normalize()
        if (part.chest === null) full.setFromUnitVectors(along, flat)
        else {
          // the front of the chest up, its flank out along the floor
          joint.fromArray(from.orientation, part.chest * 4)
          front.set(0, 0, 1).applyQuaternion(joint)
          point.set(part.side, 0, 0).applyQuaternion(joint)
          was.makeBasis(point, front, across.crossVectors(point, front))
          front.set(0, 1, 0)
          lies.makeBasis(flat, front, across.crossVectors(flat, front))
          full.setFromRotationMatrix(lies.multiply(was.transpose()))
        }
        const t = Math.min(1, part.age / LIES_AFTER)
        turn.identity().slerp(full, t * t)
        const drop = Math.min(pivot.y - (part.chest === null ? REST_HEIGHT : SIDE_LIES.height), 4.9 * part.age * part.age)
        const away = side * FLING * Math.min(part.age, LIES_AFTER)
        const sunk = (Math.max(0, part.age - LASTS) / SINKS) * SINK_DEPTH
        for (let j = 0; j < from.position.length / 3; j++) {
          point.fromArray(from.position, j * 3).sub(pivot).applyQuaternion(turn).add(pivot)
          drawn.position[j * 3] = point.x + away
          drawn.position[j * 3 + 1] = point.y - drop - sunk
          drawn.position[j * 3 + 2] = point.z
          joint.fromArray(from.orientation, j * 4).premultiply(turn).toArray(drawn.orientation, j * 4)
        }
        // the arm of a side of the chest falls loose: each length of it down to the floor, about its own joint
        for (const { root, end, moved } of part.loose) {
          pivot.fromArray(drawn.position, root * 3)
          along.fromArray(drawn.position, end * 3).sub(pivot).normalize()
          flat.set(side * 0.8, -SIDE_LIES.slope, 0.6).normalize()
          turn.identity().slerp(full.setFromUnitVectors(along, flat), t * t)
          for (const j of moved) {
            point.fromArray(drawn.position, j * 3).sub(pivot).applyQuaternion(turn).add(pivot).toArray(drawn.position, j * 3)
            joint.fromArray(drawn.orientation, j * 4).premultiply(turn).toArray(drawn.orientation, j * 4)
          }
        }
        drawEnd?.(part.skeleton, drawn, part.place, part.flag)
        gpu.set(part.body, drawn, part.place, 0, SHOW_ONLY_PARTS | part.flag)
      }
    },
  }
}

const copyOf = (pose: pure.MixablePose): pure.MixablePose => ({ position: pose.position.slice(), orientation: pose.orientation.slice(), angles: pose.angles.slice(), low: pose.low })
