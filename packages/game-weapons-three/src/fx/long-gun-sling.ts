import type * as THREE_NS from 'three'

import { HAND_PALM } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { mountFrame } from '../models/attachments/mount-frames'
import type { WeaponModel } from '../models'
import type { ForendGrip } from '../models/types'
import { CARRY_GRIP } from './long-gun-fingers'
import { limbField } from './worn-on-skin'
import type { LimbField } from './worn-on-skin'

type Three = typeof THREE_NS

/** A long gun's sling and where the gun goes when the hands let it hang from it (`LONG_GUNS.carry`). */
export const LONG_GUN_SLING = {
  /** Half the webbing's breadth and how far off the skin it lies, metres. */
  half: 0.016,
  off: 0.014,
  /** How far a plate carrier stands off the trunk under the strap: its plates on the chest and the back with the bands of shells crossed on them, its cummerbund at the flanks. */
  plate: 0.039,
  plateFlank: 0.0065,
  /** The plates reach this far round from straight ahead and straight behind, radians. */
  plateHalf: 1.0,
  /** How far below the line of its swivels the loose strap hangs while the gun is in the hands, metres. */
  sag: 0.1,
  color: 0x3f4429,
} as const

export const LONG_GUN_CARRY = {
  /** Seconds to put it away on the sling, and to bring it back to the shoulder. */
  stow: 1.06,
  draw: 1.2,
  /**
   * The shares of the way over which each hand leaves the gun. The support hand lets go before the forend is out of its reach; the one on the grip takes the gun over the shoulder, and before the
   * chest it lets go sooner: the gun rolls onto its flank there, which no wrist follows.
   */
  support: [0, 0.3],
  working: { back: [0.54, 1], front: [0.1, 0.65] },
  /** The shares of the way over which the fingers of each open: closed on the gun until it leaves the hand, and at rest right after, not with the arm all the way down. */
  opens: { support: [0, 0.06], back: [0.6, 0.68], front: [0.15, 0.24] },
  /** The share of the way over which the hand on the grip goes round from the trigger to where it carries the gun by (`LONG_GUN_GRIP.carry`). */
  regrips: [0, 0.24],
  /** The gun is where it hangs by this share of the way: to the back it is nearly there before the hand leaves it, and the hand has the rest to come down. */
  hangs: { back: 0.85, front: 1 },
  /** The share of the way over which the strap goes from hanging under the gun to lying round the body: to the back, before the gun is behind the shoulder, or the strap is left on the wrong side of the raised arm. */
  worn: { back: [0, 0.4], front: [0.05, 0.4] },
  /** The shares of the way over which the strap goes over the head, from before the face to behind the neck, then from the shoulder of the support side down the outside of its arm, and in under it. */
  over: { back: [0.22, 0.56], front: [0.25, 0.75] },
  down: { back: [0.48, 0.68], front: [0.65, 0.86] },
  under: { back: [0.65, 0.76], front: [0.83, 0.95] },
} as const

/**
 * The way between the hands and the sling: what bends the curve from where the hands have the gun to where it hangs (the two middle points of a cubic). `muzzle` and `flank` are the ways the muzzle
 * and the gun's own z point, `grip` where its grip is, metres of a grown man's chest: all in the chest's frame, for a gun fired from the left shoulder (the right one is its mirror).
 * To the back it goes over the firing shoulder, as one slings a gun: muzzle up before it, then over and down behind it, the elbow up. Round the side of the body no wrist follows it.
 */
export const LONG_GUN_COURSE = {
  back: [
    { muzzle: [0.2, 0.95, 0.2], flank: [-1, 0, 0], grip: [0.3, 0.2, 0.4] },
    { muzzle: [0.6, 0.2, -0.8], flank: [-0.5, 0.9, -0.2], grip: [0.37, 0.58, -0.05] },
  ],
  front: [
    { muzzle: [-0.2, 0, 1], flank: [-1, 0, 0], grip: [0.15, 0.1, 0.4] },
    { muzzle: [-0.6, -0.8, 0.3], flank: [-0.9, 0, 0.4], grip: [0.12, 0.15, 0.38] },
  ],
} as const
/** The chest those places are on: half its breadth and its height, metres. */
const COURSE_CHEST = { wide: 0.19, top: 0.34 } as const
/** How far the strap passes over the crown and before the face, metres. */
const OVER_HEAD = { up: 0.05, ahead: 0.2 } as const
/** Where on the outside of the arm of the support side it is when it goes in under it: past the flank, and over the foot of the thorax, metres. */
const ROUND_ARM = { out: 0.19, up: 0.05 } as const
/** Where along a long gun its grip is, a share of its length from the butt. */
const GRIP_AT = 0.3

export type SlingSide = 'back' | 'front'

/** The drawn parts of a body the gun and its strap go round. */
const FLESH = /^(skin:(pelvis|lumbar|thoracic|neck|upperArm|forearm|palm|thigh)|joint:wrist|cranium)/
/** Those of an arm, the hand with it. */
const OF_ARM = /arm|palm|wrist/i
/** The heights the oval of the chest is read at: it is far narrower at the waist than under the arms. */
const LEVELS = 8
const POINTS = 40
/**
 * The loose strap by the handle of a forend: `clear` metres ahead of the forend's front end it is already below it, and goes on down `fall` per metre for `sinks` metres back from there; it swings aside from the front
 * swivel to be wholly so `full` metres ahead of the handle, stays until as far behind it, and is back under the gun `back` metres on.
 */
const PAST_HANDLE = { clear: 0.004, fall: 0.45, sinks: 0.04, full: 0.02, back: 0.24, ease: 0.06 } as const
/** How many times the breadth of each row of the strap is evened with its neighbours': the webbing twists little by little. */
const TWIST_PASSES = 10
/** The most the webbing twists from one row to the next, radians. */
const MOST_TWIST = 0.35
/** The share of its neighbour's way off a body that a row of the strap goes too: alone, one row pushed out left a corner. */
const FOLLOWS = 0.8
const PASSES = 14
/** How many times the strap is evened again once it has gone round a handle on the forend. */
const HANDLE_PASSES = 4

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** Seconds the arm takes to hang by the body once the gun is on the back, and to give the strap its room again: together with the hand's own way it threw the elbow. */
const RESTS = 0.4

export interface LongGunSling {
  /** How far it is on its way to hanging from the sling: 0 in the hands, 1 let go. */
  readonly away: number
  readonly side: SlingSide
  /** How much of the strap goes down between the arm of the firing side and the flank, 0..1: none once the gun rests on the back. */
  readonly atFlank: number
  readonly moving: 'holster' | 'draw' | null
  /** The shares of the way each hand has let go. */
  readonly released: { readonly working: number; readonly support: number; readonly opened: { readonly working: number; readonly support: number } }
  /** The grip the hand carries the gun by, and how far it has gone round to it. */
  readonly grip: { readonly name: string; readonly share: number; readonly along: number }
  /** The strap and its swivels, a child of the model. */
  readonly root: THREE_NS.Object3D
  /** The sling accessory is on the gun (it starts so): taken off, there is no strap and nothing to hang it by. */
  fit(on: boolean): void
  readonly fitted: boolean
  /** The body that wears it (its root: joints by name, skin by mesh name). */
  wornOn(body: THREE_NS.Object3D): void
  stow(side: SlingSide, seconds?: number): boolean
  draw(seconds?: number): boolean
  /** Hanging from the sling at once. */
  put(side: SlingSide): boolean
  update(dt: number): void
  /** Takes the gun as the hands have it (`hand` carries it, `gun` is the frame of the model; body space) to where the sling has it now. */
  carry(hand: THREE_NS.Object3D, gun: THREE_NS.Object3D): void
  /** After the body settled: the strap laid from swivel to swivel round it. `frame`: what stands as the model, in the body's space. */
  lay(frame: THREE_NS.Object3D): void
  dispose(): void
}

export const createLongGunSling = (THREE: Three, model: WeaponModel, side: 'R' | 'L'): LongGunSling | null => {
  const frame = mountFrame(model, 'sling')
  if (!frame?.secondary) return null
  const { sag, half, off } = LONG_GUN_SLING
  model.root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model.root)
  const middle = box.getCenter(new THREE.Vector3()).applyMatrix4(model.root.matrixWorld.clone().invert())
  const size = box.getSize(new THREE.Vector3())
  const front = new THREE.Vector3(...frame.position), rear = new THREE.Vector3(...frame.secondary)

  const own = new THREE.Group()
  own.name = 'long-gun-sling'
  const material = new THREE.MeshStandardMaterial({ color: LONG_GUN_SLING.color, roughness: 0.92, metalness: 0, side: THREE.DoubleSide })
  const metal = new THREE.MeshStandardMaterial({ color: 0x222427, roughness: 0.5, metalness: 0.8 })
  const geometry = new THREE.BufferGeometry()
  const vertices = new THREE.BufferAttribute(new Float32Array(POINTS * 2 * 3), 3)
  vertices.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', vertices)
  const index: number[] = []
  for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  geometry.setIndex(index)
  const strap = new THREE.Mesh(geometry, material)
  strap.name = 'long-gun-strap'
  strap.frustumCulled = false
  strap.visible = false
  own.add(strap)
  const swivels = [front, rear].map((at) => {
    const swivel = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0022, 6, 12), metal)
    swivel.position.copy(at)
    own.add(swivel)
    return swivel
  })
  model.root.add(own)

  /** The firing side, as the body's x (its left). */
  const firing = side === 'R' ? -1 : 1
  let body: THREE_NS.Object3D | null = null
  let chest: THREE_NS.Object3D | null = null
  /** `isUnder`: the arm of the support side, which the strap worn goes under, on the flank. `field`: the trunk's own outline, which the strap lies on: an oval that holds the whole of a section stands 3 cm off the flank, where the arm is. */
  const flesh: { mesh: THREE_NS.Mesh; isUnder: boolean; field: LimbField | null; center: THREE_NS.Vector3; half: THREE_NS.Vector3; into: THREE_NS.Matrix4; out: THREE_NS.Matrix4 }[] = []
  /** The thorax about its joint: half its breadth, that of its foot at the flank the strap goes round, its front, its back, its top. */
  const trunk = { wide: 0.17, flank: 0.14, front: 0.12, back: -0.12, top: 0.3, low: 0, /** The top of the head. */ crown: 0.54 }

  const toBody = new THREE.Matrix4(), chestAt = new THREE.Matrix4(), mat = new THREE.Matrix4()
  const chestTurn = new THREE.Quaternion(), chestPlace = new THREE.Vector3(), unit = new THREE.Vector3()
  /** The body's matrices as they stand: where each part and the chest are in its own space. */
  const read = (): void => {
    body!.updateWorldMatrix(true, false)
    toBody.copy(body!.matrixWorld).invert()
    chest!.updateWorldMatrix(true, false)
    chestAt.multiplyMatrices(toBody, chest!.matrixWorld).decompose(chestPlace, chestTurn, unit)
    for (const part of flesh) {
      part.mesh.updateWorldMatrix(true, false)
      part.out.multiplyMatrices(toBody, part.mesh.matrixWorld)
      part.into.copy(part.out).invert()
    }
  }
  /** How far a plate carrier stands off the trunk it is worn on, 0 bare. */
  let isPlated = false
  /** The chest's skin, height by height, its own frame: the middle and half of its breadth and depth. */
  const levels = new Float64Array(LEVELS * 4)
  let chestLow = 0, chestStep = 1
  const column = { x: 0, z: 0, wide: 0, deep: 0 }
  /** The oval of a part at the height `y` of its frame: its block's, or the chest's own at that height (under a plate carrier only its breadth: the plates stand on the deepest of the chest all the way up). */
  const columnOf = (name: string, center: THREE_NS.Vector3, size: THREE_NS.Vector3, y: number): typeof column => {
    if (name !== 'skin:thoracic') return Object.assign(column, { x: center.x, z: center.z, wide: size.x, deep: size.z })
    const at = Math.min(LEVELS - 1, Math.max(0, (y - chestLow) / chestStep - 0.5)), under = Math.min(LEVELS - 2, Math.floor(at)), share = at - under
    const read = (i: number): number => levels[under * 4 + i]! + (levels[under * 4 + 4 + i]! - levels[under * 4 + i]!) * share
    return Object.assign(column, { x: read(0), wide: read(2), z: isPlated ? center.z : read(1), deep: isPlated ? size.z : read(3) })
  }
  const readLevels = (mesh: THREE_NS.Mesh): void => {
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index, bounds = mesh.geometry.boundingBox!
    chestLow = bounds.min.y
    chestStep = (bounds.max.y - bounds.min.y) / LEVELS
    const spots: THREE_NS.Vector2[][] = Array.from({ length: LEVELS }, () => [])
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = new THREE.Vector3()
    for (let i = 0; i < (index ? index.count : position.count); i += 3) {
      ;[a, b, c].forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k))
      // across its faces too: the rings of its corners are farther apart than the levels
      for (let u = 0; u <= 4; u++) for (let v = 0; u + v <= 4; v++) {
        at.set(0, 0, 0).addScaledVector(a, u / 4).addScaledVector(b, v / 4).addScaledVector(c, 1 - (u + v) / 4)
        spots[Math.min(LEVELS - 1, Math.max(0, Math.floor((at.y - chestLow) / chestStep)))]!.push(new THREE.Vector2(at.x, at.z))
      }
    }
    spots.forEach((own, i) => {
      const box = new THREE.Box2().setFromPoints(own)
      const x = (box.min.x + box.max.x) / 2, z = (box.min.y + box.max.y) / 2, wide = (box.max.x - box.min.x) / 2, deep = (box.max.y - box.min.y) / 2
      // a section is squarer than the oval in its box: the oval is grown until it holds it all
      const grown = own.reduce((most, spot) => Math.max(most, Math.hypot((spot.x - x) / wide, (spot.y - z) / deep)), 1)
      levels.set([x, z, wide * grown, deep * grown], i * 4)
    })
  }

  const local = new THREE.Vector3(), skin = { x: 0, z: 0, radius: 0 }
  /** Pushes a point of the body's space out of every part it is in, `margin` off the skin, the trunk by its own outline and each other part taken as the oval column its own block holds; out of the arm it is worn under only until it is (`under`): that arm lies on it. */
  const pushOut = (point: THREE_NS.Vector3, off: number, under: number): void => {
    for (const { mesh, isUnder, field, center, half: size, into, out } of flesh) {
      const share = isUnder ? 1 - under : 1
      if (share <= 0) continue
      const worn = isPlated && mesh.name === 'skin:thoracic'
      const margin = off + (worn ? LONG_GUN_SLING.plate : 0), flank = off + (worn ? LONG_GUN_SLING.plateFlank : 0)
      local.copy(point).applyMatrix4(into)
      if (Math.abs(local.y - center.y) > size.y + margin) continue
      if (mesh.name.startsWith('cranium')) {
        // over the crown it goes over, not to one side of the head and then, the next frame, to the other
        const x = local.x - center.x, y = local.y - center.y, z = local.z - center.z
        const inside = Math.hypot(x / (size.x + margin), y / (size.y + margin), z / (size.z + margin))
        if (inside < 1 && inside > 1e-4) point.copy(local.set(x, y, z).divideScalar(inside).add(center)).applyMatrix4(out)
        continue
      }
      let oval: { readonly x: number; readonly z: number } = columnOf(mesh.name, center, size, local.y), far = Math.hypot((local.x - oval.x) / (column.wide + flank), (local.z - oval.z) / (column.deep + margin))
      if (field) {
        const isOnPlate = worn && Math.atan2(Math.abs(local.x - oval.x), Math.abs(local.z - oval.z)) < LONG_GUN_SLING.plateHalf
        if (!isOnPlate || far >= 1) {
          oval = field.skinAt(local, skin)
          far = Math.hypot(local.x - skin.x, local.z - skin.z) / (skin.radius + flank)
        }
      }
      if (far >= 1 || far < 1e-4) continue
      const grown = 1 + (1 / far - 1) * share
      local.x = oval.x + (local.x - oval.x) * grown
      local.z = oval.z + (local.z - oval.z) * grown
      point.copy(local).applyMatrix4(out)
    }
  }

  /** A place and a turn of the gun's frame. */
  const newPose = (): { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
  const stowed = newPose(), now = newPose()
  /** The curve of the way, from the hands (first) to the sling (last), each at its grip. */
  const course = [newPose(), newPose(), newPose(), newPose()]
  const grip = new THREE.Vector3(box.min.x + size.x * GRIP_AT, middle.y, 0)
  const setPose = (pose: (typeof course)[number], position: THREE_NS.Vector3, quaternion: THREE_NS.Quaternion): void => {
    pose.position.copy(position)
    pose.quaternion.copy(quaternion)
  }
  const basis = new THREE.Matrix4(), muzzle = new THREE.Vector3(), up = new THREE.Vector3(), way = new THREE.Vector3(), centre = new THREE.Vector3(), probe = new THREE.Vector3()
  /** The gun turned with its muzzle along `ahead` and its flank toward `out` (the chest joint's frame), and the point `pivot` of it at `at`, into the body's space. */
  const lie = (ahead: readonly [number, number, number], out: readonly [number, number, number], at: readonly [number, number, number], pivot: THREE_NS.Vector3, into: (typeof course)[number]): void => {
    muzzle.set(...ahead).normalize()
    way.set(...out)
    way.addScaledVector(muzzle, -way.dot(muzzle)).normalize()
    up.crossVectors(way, muzzle)
    into.quaternion.setFromRotationMatrix(basis.makeBasis(muzzle, up, way)).premultiply(chestTurn)
    into.position.set(...at).applyMatrix4(chestAt).sub(centre.copy(pivot).applyQuaternion(into.quaternion))
  }
  const heading = new THREE.Vector3()
  /** How far along `out` a point of the body's space goes to be `off` the skin of every part it is in: pushed to the nearest side instead, a barrel across the middle of the hips stayed there. */
  const leaves = (point: THREE_NS.Vector3, out: THREE_NS.Vector3, off: number): number => {
    let most = 0
    for (const { mesh, center, half: size, into } of flesh) {
      // the arms move with the gun they hold: put off them, it moves them, and is put off them again the next frame
      if (OF_ARM.test(mesh.name)) continue
      const worn = isPlated && mesh.name === 'skin:thoracic'
      const margin = off + (worn ? LONG_GUN_SLING.plate : 0), flank = off + (worn ? LONG_GUN_SLING.plateFlank : 0)
      local.copy(point).applyMatrix4(into)
      if (Math.abs(local.y - center.y) > size.y + margin) continue
      const oval = columnOf(mesh.name, center, size, local.y)
      heading.copy(point).add(out).applyMatrix4(into).sub(local)
      const x = (local.x - oval.x) / (oval.wide + flank), z = (local.z - oval.z) / (oval.deep + margin), dx = heading.x / (oval.wide + flank), dz = heading.z / (oval.deep + margin)
      const inside = 1 - x * x - z * z, steep = dx * dx + dz * dz
      if (inside <= 0 || steep < 1e-6) continue
      const along = x * dx + z * dz
      most = Math.max(most, (Math.sqrt(along * along + steep * inside) - along) / steep)
    }
    return most
  }
  /** Moves the gun along `out` until nothing along it is inside the body. */
  const clear = (pose: { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }, out: THREE_NS.Vector3): void => {
    for (let pass = 0; pass < 3; pass++) {
      let most = 0
      for (let i = 0; i <= 8; i++) {
        probe.set(box.min.x + (size.x * i) / 8, middle.y, 0).applyQuaternion(pose.quaternion).add(pose.position)
        most = Math.max(most, leaves(probe, out, size.z / 2 + 0.012))
      }
      if (most <= 1e-4) return
      pose.position.addScaledVector(out, most)
    }
  }
  const outWay = new THREE.Vector3()
  /** A left-handed one is the mirror of a right-handed one: the same side of the gun is up, and it is the gun's other face that is to the body. */
  const lay2 = (where: SlingSide): void => {
    const { wide, front: ahead, back, top } = trunk
    LONG_GUN_COURSE[where].forEach(({ muzzle: [mx, my, mz], flank: [x, y, z], grip: [across, high, deep] }, i) => {
      lie([firing * mx, my, mz], [x, firing * y, firing * z], [(firing * across * wide) / COURSE_CHEST.wide, (high * top) / COURSE_CHEST.top, deep], grip, course[i + 1]!)
    })
    if (where === 'back') {
      // muzzle down across the back toward the support side, the butt behind the firing shoulder
      lie([-firing * 0.38, -0.92, 0], [0, 0, -firing], [0, top * 0.35, back - 0.03], middle, stowed)
      clear(stowed, outWay.set(0, 0, -1).applyQuaternion(chestTurn))
    } else {
      lie([-firing * 0.42, -0.9, 0], [0, 0, firing], [0, top * 0.05, ahead + 0.03], middle, stowed)
      clear(stowed, outWay.set(0, 0, 1).applyQuaternion(chestTurn))
    }
  }

  const points = Array.from({ length: POINTS }, () => new THREE.Vector3())
  const worn = Array.from({ length: 8 }, () => new THREE.Vector3())
  const swivelA = new THREE.Vector3(), swivelB = new THREE.Vector3(), along = new THREE.Vector3()
  const arch = new THREE.Vector3()
  /** Takes a point of the worn route that is behind the neck (`into`, the chest's frame) there from before the face, over the crown of the head. */
  const overHead = (into: THREE_NS.Vector3, over: number): void => {
    const angle = Math.PI * Math.min(1, over / 0.8), { top, crown } = trunk
    arch.set(into.x, top + (crown + OVER_HEAD.up - top) * Math.sin(angle), OVER_HEAD.ahead * Math.cos(angle))
    into.lerpVectors(arch, into, eased(0.6, 1, over))
  }
  /** The strap over the shoulder of the firing side and across the face of the body the gun is not on, as far as it has got there: `over` the head, `down` the arm of the support side, `under` it. */
  const route = (where: SlingSide, over: number, down: number, under: number): void => {
    const { wide, flank, front: ahead, back, top, low } = trunk
    const isBack = where === 'back', near = isBack ? back : ahead, far = isBack ? ahead : back
    const shoulder = firing * wide * 0.62
    worn[0]!.copy(swivelA)
    // on the flank itself, inside the arm that hangs there: from before the chest onto the shoulder, and down from it
    const flankAt = worn[2]!.set(-firing * wide * 0.5, top * 0.9, OVER_HEAD.ahead).lerp(arch.set(-shoulder, top + 0.04, 0), over)
    flankAt.lerp(arch.set(-firing * (flank + ROUND_ARM.out), low + ROUND_ARM.up, 0), down).lerp(arch.set(-firing * flank, low + 0.02, 0), under).applyMatrix4(chestAt)
    worn[3]!.set(-firing * wide * 0.3, top * 0.35, far * 1.15)
    worn[4]!.set(shoulder, top * 0.92, far * 0.9)
    if (!isBack) {
      overHead(worn[3]!, over)
      overHead(worn[4]!, over)
    }
    worn[3]!.applyMatrix4(chestAt)
    worn[4]!.applyMatrix4(chestAt)
    worn[5]!.set(shoulder, top + 0.04, 0).applyMatrix4(chestAt)
    worn[6]!.set(shoulder, top * 0.92, near * 0.9).applyMatrix4(chestAt)
    worn[7]!.copy(swivelB)
    // between the muzzle and the flank it is behind the neck, or before the chest, and once under the arm nowhere but on the way from one to the other
    worn[1]!.set(-firing * 0.06, top, near * 1.3)
    if (isBack) overHead(worn[1]!, over)
    else worn[1]!.z = OVER_HEAD.ahead
    worn[1]!.applyMatrix4(chestAt).lerp(arch.lerpVectors(worn[0]!, worn[2]!, 0.5), under)
  }
  /** Point `share` of the way along the worn route, by its length. */
  const onRoute = (share: number, into: THREE_NS.Vector3): void => {
    let whole = 0
    for (let i = 1; i < worn.length; i++) whole += worn[i]!.distanceTo(worn[i - 1]!)
    let left = whole * share
    for (let i = 1; i < worn.length; i++) {
      const length = worn[i]!.distanceTo(worn[i - 1]!)
      if (left <= length || i === worn.length - 1) return void into.lerpVectors(worn[i - 1]!, worn[i]!, length > 0 ? Math.min(1, left / length) : 0)
      left -= length
    }
  }

  const pastAt = new THREE.Vector3(), handleAt = new THREE.Vector3(), tipAt = new THREE.Vector3()
  /** The loose strap past a forend with a handle (`ForendGrip`), as far as it is loose (`share`): under the forend's front end, and by the handle on the side the support arm does not come from, outside the fingers that close round it. The gun's frame. */
  const passHandle = (grip: ForendGrip, share: number): void => {
    const { clear, fall, sinks, full, back, ease } = PAST_HANDLE
    model.root.worldToLocal(grip.pivot.getWorldPosition(handleAt))
    model.root.worldToLocal(grip.pivot.localToWorld(tipAt.set(grip.tip.ahead, grip.tip.up, 0)))
    let aside = 0
    for (const { halfWidth } of grip.sections) aside = Math.max(aside, halfWidth)
    aside += HAND_PALM.halfThickness * 2 + half
    const rise = Math.max(1e-3, front.x - handleAt.x - full)
    for (let i = 1; i < POINTS - 1; i++) {
      const p = pastAt.copy(points[i]!).sub(gun.position).applyQuaternion(inverse)
      const under = tipAt.x + clear - p.x
      // as far back as it hangs that low by itself: ended at the handle, it leapt up there
      // eased in from before the handle's end: taken down all at once there, it turned a corner
      const near = Math.min(1, Math.max(0, 1 + under / ease))
      if (near > 0) p.y += (Math.min(p.y, tipAt.y - half - Math.min(Math.max(0, under), sinks) * fall) - p.y) * share * near * near * (3 - 2 * near)
      // no corner where it leaves or comes back: it pivots on the swivel, and eases out and in
      const behind = Math.min(1, Math.max(0, (handleAt.x - full - p.x) / back))
      const out = p.x > handleAt.x ? Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, (front.x - p.x) / rise))) : (1 + Math.cos(Math.PI * behind)) / 2
      p.z += (side === 'R' ? 1 : -1) * aside * share * out
      points[i]!.copy(p.applyQuaternion(gun.quaternion).add(gun.position))
    }
  }

  const ways = Array.from({ length: POINTS }, () => new THREE.Vector3())
  const breadths = Array.from({ length: POINTS }, () => new THREE.Vector3())
  const before = new THREE.Vector3(), here = new THREE.Vector3()
  const shifts = Array.from({ length: POINTS }, () => new THREE.Vector3())
  /**
   * Which way the strap is broad at each point: its flat lies on the trunk, across its own way and the way out of the body. Where it runs straight out of the body that says nothing (and it turned
   * over from one point to the next): each row takes after its neighbours, the more the less it has to say.
   */
  const spreadBreadths = (): void => {
    for (let i = 0; i < POINTS; i++) {
      ways[i]!.subVectors(points[Math.min(POINTS - 1, i + 1)]!, points[Math.max(0, i - 1)]!).normalize()
      normal.subVectors(points[i]!, chestPlace)
      normal.y = 0
      // out of the body is across the strap, not along it: with what runs along it left in, webbing hanging in the air lay down flat by the support hand
      here.copy(ways[i]!).setY(0)
      normal.normalize().addScaledVector(here, -normal.dot(here))
      const breadth = breadths[i]!.crossVectors(ways[i]!, normal)
      // the same edge stays the same edge: turned over, the band crossed itself
      if (i > 0 && breadth.dot(breadths[i - 1]!) < 0) breadth.negate()
    }
    for (let pass = 0; pass < TWIST_PASSES; pass++) {
      before.copy(breadths[0]!)
      for (let i = 0; i < POINTS; i++) {
        here.copy(breadths[i]!)
        breadths[i]!.multiplyScalar(2).add(before).add(breadths[Math.min(POINTS - 1, i + 1)]!).multiplyScalar(0.25)
        before.copy(here)
      }
    }
    for (let i = 0; i < POINTS; i++) {
      const breadth = breadths[i]!, way = ways[i]!
      breadth.addScaledVector(way, -breadth.dot(way)).normalize()
      if (i === 0) continue
      // and never more than this from one row to the next: where one way of lying gives over to another it would turn at once
      here.copy(breadths[i - 1]!).addScaledVector(way, -breadths[i - 1]!.dot(way)).normalize()
      if (here.angleTo(breadth) <= MOST_TWIST) continue
      const turned = before.crossVectors(here, breadth).dot(way) < 0 ? -MOST_TWIST : MOST_TWIST
      breadth.copy(here).applyAxisAngle(way, turned)
    }
    for (const breadth of breadths) breadth.multiplyScalar(half)
  }

  let isFitted = true
  let where: SlingSide = 'back'
  let progress = 0
  let goal = 0
  /** The gun lies on the back and nothing moves it, 0..1, come to little by little. */
  let atRest = 0
  let seconds: number = LONG_GUN_CARRY.stow
  const released = { working: 0, support: 0, opened: { working: 0, support: 0 } }
  const carrying = { name: CARRY_GRIP, share: 0, along: 0 }
  const settleReleased = (): void => {
    const [from, to] = LONG_GUN_CARRY.working[where]
    released.working = eased(from, to, progress)
    released.support = eased(...LONG_GUN_CARRY.support, progress)
    const { opens } = LONG_GUN_CARRY
    released.opened.working = eased(opens[where][0], opens[where][1], progress)
    released.opened.support = eased(opens.support[0], opens.support[1], progress)
    carrying.share = eased(...LONG_GUN_CARRY.regrips, progress)
  }
  const inverse = new THREE.Quaternion(), turn = new THREE.Quaternion(), point = new THREE.Vector3(), normal = new THREE.Vector3()
  const gunAt = new THREE.Vector3(), gunTurn = new THREE.Quaternion()
  const gun = newPose()

  return {
    get away() {
      return eased(0, 1, progress)
    },
    get side() {
      return where
    },
    get atFlank() {
      return 1 - eased(0, 1, atRest)
    },
    get moving() {
      return progress === goal ? null : goal === 1 ? 'holster' : 'draw'
    },
    released,
    grip: carrying,
    root: own,
    fit(on) {
      isFitted = on
      // another stock or forend moves the swivels
      const now = mountFrame(model, 'sling')
      if (now?.secondary) {
        front.fromArray(now.position)
        rear.fromArray(now.secondary)
        swivels[0]!.position.copy(front)
        swivels[1]!.position.copy(rear)
      }
      // taken off while the gun hangs from it, it stays until the gun is back in the hands
      own.visible = on || progress > 0
    },
    get fitted() {
      return isFitted
    },
    wornOn(next) {
      body = next
      chest = next.getObjectByName('thoracic') ?? null
      flesh.length = 0
      next.updateMatrixWorld(true)
      isPlated = next.getObjectByName('carry:vest') !== undefined
      next.traverse((node) => {
        const mesh = node as THREE_NS.Mesh
        if (!mesh.isMesh || !FLESH.test(mesh.name)) return
        mesh.geometry.computeBoundingBox()
        const bounds = mesh.geometry.boundingBox!
        flesh.push({ mesh, isUnder: OF_ARM.test(mesh.name) && mesh.parent!.name.endsWith(side === 'R' ? 'L' : 'R'), field: /^skin:(pelvis|lumbar|thoracic)$/.test(mesh.name) ? limbField(THREE, mesh) : null, center: bounds.getCenter(new THREE.Vector3()), half: bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5), into: new THREE.Matrix4(), out: new THREE.Matrix4() })
      })
      const thorax = flesh.find(({ mesh }) => mesh.name === 'skin:thoracic')
      if (!chest || !thorax) return
      readLevels(thorax.mesh)
      // the arms first: where one hangs against the flank, the trunk has the last word and the strap stays on it
      flesh.sort((a, b) => Number(OF_ARM.test(b.mesh.name)) - Number(OF_ARM.test(a.mesh.name)))
      chest.updateWorldMatrix(true, false)
      mat.copy(chest.matrixWorld).invert().multiply(thorax.mesh.matrixWorld)
      const bounds = thorax.mesh.geometry.boundingBox!.clone().applyMatrix4(mat)
      trunk.wide = (bounds.max.x - bounds.min.x) / 2
      trunk.flank = thorax.field!.skinAt(local.set(-firing, bounds.min.y + 0.02, 0), skin).radius
      trunk.front = bounds.max.z
      trunk.back = bounds.min.z
      trunk.top = bounds.max.y
      trunk.low = bounds.min.y
      for (const { mesh } of flesh) if (mesh.name.startsWith('cranium')) trunk.crown = mesh.geometry.boundingBox!.clone().applyMatrix4(mat.copy(chest.matrixWorld).invert().multiply(mesh.matrixWorld)).max.y
    },
    stow(side, time) {
      if (!isFitted || !chest || progress !== 0 || goal !== 0) return false
      where = side
      goal = 1
      seconds = time ?? LONG_GUN_CARRY.stow
      return true
    },
    draw(time) {
      if (progress !== 1) return false
      goal = 0
      seconds = time ?? LONG_GUN_CARRY.draw
      return true
    },
    put(side) {
      if (!isFitted) return false
      where = side
      progress = goal = 1
      atRest = where === 'back' ? 1 : 0
      settleReleased()
      return true
    },
    update(dt) {
      const isAtRest = where === 'back' && progress === 1 && goal === 1
      atRest = Math.min(1, Math.max(0, atRest + ((isAtRest ? 1 : -1) * dt) / RESTS))
      if (progress === goal) return
      progress = goal > progress ? Math.min(goal, progress + dt / seconds) : Math.max(goal, progress - dt / seconds)
      settleReleased()
      own.visible = isFitted || progress > 0
    },
    carry(hand, gun) {
      if (progress <= 0 || !chest) return
      read()
      lay2(where)
      gun.getWorldPosition(gunAt)
      gun.getWorldQuaternion(gunTurn)
      // one curve all the way, eased at its ends alone, and nothing of it read from the arms, which are where the gun takes them
      const k = eased(0, LONG_GUN_CARRY.hangs[where], progress)
      setPose(course[0]!, gunAt, gunTurn)
      setPose(course[course.length - 1]!, stowed.position, stowed.quaternion)
      for (const each of course) each.position.add(centre.copy(grip).applyQuaternion(each.quaternion))
      for (let left = course.length - 1; left > 0; left--) for (let i = 0; i < left; i++) {
        course[i]!.position.lerp(course[i + 1]!.position, k)
        course[i]!.quaternion.slerp(course[i + 1]!.quaternion, k)
      }
      now.quaternion.copy(course[0]!.quaternion)
      now.position.copy(course[0]!.position).sub(centre.copy(grip).applyQuaternion(now.quaternion))
      turn.copy(now.quaternion).multiply(gunTurn.invert())
      hand.position.sub(gunAt).applyQuaternion(turn).add(now.position)
      hand.quaternion.premultiply(turn)
      hand.updateMatrixWorld(true)
    },
    lay(stands) {
      strap.visible = chest !== null
      if (!chest) return
      read()
      stands.getWorldPosition(gun.position)
      stands.getWorldQuaternion(gun.quaternion)
      inverse.copy(gun.quaternion).invert()
      const [loose, tight] = LONG_GUN_CARRY.worn[where]
      const slung = eased(loose, tight, progress)
      swivelA.copy(front).applyQuaternion(gun.quaternion).add(gun.position)
      swivelB.copy(rear).applyQuaternion(gun.quaternion).add(gun.position)
      const passed = (what: 'over' | 'down' | 'under'): number => eased(LONG_GUN_CARRY[what][where][0], LONG_GUN_CARRY[what][where][1], progress)
      const over = passed('over'), down = passed('down'), under = passed('under')
      route(where, over, down, under)
      for (let i = 0; i < POINTS; i++) {
        const share = i / (POINTS - 1), p = points[i]!
        p.lerpVectors(swivelA, swivelB, share)
        p.y -= sag * 4 * share * (1 - share) * (1 - slung)
        if (slung > 0) {
          onRoute(share, along)
          p.lerp(along, slung)
        }
      }
      for (let pass = 0; pass < PASSES; pass++) {
        // the webbing draws tight on what it goes round, and slips off a hand it falls across to one side of it: left loose there, one point went round one side of the hand and the next round the other
        for (let i = 1; i < POINTS - 1; i++) points[i]!.lerp(along.addVectors(points[i - 1]!, points[i + 1]!).multiplyScalar(0.5), 0.45)
        for (let i = 1; i < POINTS - 1; i++) pushOut(points[i]!, off, under)
      }
      const grip = model.parts.forendGrip
      if (grip && slung < 1) {
        passHandle(grip, 1 - slung)
        // the handle is gone round after the webbing drew tight: it draws tight again, or it kept the corner where it was taken down and aside
        for (let pass = 0; pass < HANDLE_PASSES; pass++) for (let i = 1; i < POINTS - 1; i++) points[i]!.lerp(along.addVectors(points[i - 1]!, points[i + 1]!).multiplyScalar(0.5), 0.45)
      }
      chestPlace.setFromMatrixPosition(chestAt)
      spreadBreadths()
      // its edges are as much the strap as its middle: what one is pushed, the whole row goes, or the band narrowed there
      for (let i = 1; i < POINTS - 1; i++) {
        const p = points[i]!, shift = shifts[i]!.set(0, 0, 0)
        for (const edge of [-1, 1] as const) {
          pushOut(point.copy(p).add(shift).addScaledVector(breadths[i]!, edge), off, under)
          shift.copy(point.sub(p).addScaledVector(breadths[i]!, -edge))
        }
      }
      for (const [from, step] of [[2, 1], [POINTS - 3, -1]] as const) for (let i = from; i > 0 && i < POINTS - 1; i += step) {
        const led = point.copy(shifts[i - step]!).multiplyScalar(FOLLOWS)
        if (led.lengthSq() > shifts[i]!.lengthSq()) shifts[i]!.copy(led)
      }
      // going round the body each edge finds its own way off it, as it did: moved whole, the band dug into what the other edge lies on
      const round = Math.min(1, slung * 5)
      for (let i = 0; i < POINTS; i++) for (const edge of [-1, 1] as const) {
        point.copy(points[i]!).addScaledVector(breadths[i]!, edge)
        if (i > 0 && i < POINTS - 1 && round > 0) pushOut(point, off, under)
        point.lerp(here.copy(points[i]!).add(shifts[i]!).addScaledVector(breadths[i]!, edge), 1 - round).sub(gun.position).applyQuaternion(inverse)
        vertices.setXYZ(i * 2 + (edge + 1) / 2, point.x, point.y, point.z)
      }
      vertices.needsUpdate = true
      geometry.computeVertexNormals()
    },
    dispose() {
      discardObject3D(own)
      own.removeFromParent()
    },
  }
}
