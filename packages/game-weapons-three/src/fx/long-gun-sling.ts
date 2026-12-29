import type * as THREE_NS from 'three'

import { discardObject3D } from '@adatechnology/game-shapes-three'
import { mountFrame } from '../models/attachments/mount-frames'
import type { WeaponModel } from '../models'

type Three = typeof THREE_NS

/** A long gun's sling and where the gun goes when the hands let it hang from it (`LONG_GUNS.carry`). */
export const LONG_GUN_SLING = {
  /** Half the webbing's breadth and how far off the skin it lies, metres. */
  half: 0.016,
  off: 0.014,
  plate: 0.032,
  /** How far below the line of its swivels the loose strap hangs while the gun is in the hands, metres. */
  sag: 0.1,
  color: 0x3f4429,
} as const

export const LONG_GUN_CARRY = {
  /** Seconds to put it away on the sling, and to bring it back to the shoulder. */
  stow: 0.9,
  draw: 0.8,
  /** The shares of the way at which each hand leaves the gun. */
  support: [0.12, 0.42],
  working: [0.55, 0.92],
} as const

export type SlingSide = 'back' | 'front'

/** The drawn parts of a body the gun and its strap go round. */
const FLESH = /^(skin:(pelvis|lumbar|thoracic|neck|upperArm|forearm|thigh)|cranium)/
const POINTS = 40
const PASSES = 14

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export interface LongGunSling {
  /** How far it is on its way to hanging from the sling: 0 in the hands, 1 let go. */
  readonly away: number
  readonly side: SlingSide
  readonly moving: 'holster' | 'draw' | null
  /** The shares of the way each hand has let go. */
  readonly released: { readonly working: number; readonly support: number }
  /** The strap and its swivels, a child of the model. */
  readonly root: THREE_NS.Object3D
  /** The body that wears it (its root: joints by name, skin by mesh name). */
  wornOn(body: THREE_NS.Object3D): void
  stow(side: SlingSide, seconds?: number): boolean
  draw(seconds?: number): boolean
  /** Hanging from the sling at once. */
  put(side: SlingSide): true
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
  for (const at of [front, rear]) {
    const swivel = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0022, 6, 12), metal)
    swivel.position.copy(at)
    own.add(swivel)
  }
  model.root.add(own)

  /** The firing side, as the body's x (its left). */
  const firing = side === 'R' ? -1 : 1
  let body: THREE_NS.Object3D | null = null
  let chest: THREE_NS.Object3D | null = null
  const flesh: { mesh: THREE_NS.Mesh; center: THREE_NS.Vector3; half: THREE_NS.Vector3; into: THREE_NS.Matrix4; out: THREE_NS.Matrix4 }[] = []
  /** The thorax about its joint: half its breadth, its front, its back, its top. */
  const trunk = { wide: 0.17, front: 0.12, back: -0.12, top: 0.3, low: 0 }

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
  let plate = 0
  const local = new THREE.Vector3()
  /** Pushes a point of the body's space out of every part it is in, `margin` off the skin, each part taken as the oval column its own block holds. */
  const pushOut = (point: THREE_NS.Vector3, off: number): void => {
    for (const { mesh, center, half: size, into, out } of flesh) {
      const margin = off + (mesh.name === 'skin:thoracic' ? plate : 0)
      local.copy(point).applyMatrix4(into).sub(center)
      if (Math.abs(local.y) > size.y + margin) continue
      const x = local.x / (size.x + margin), z = local.z / (size.z + margin)
      const far = Math.hypot(x, z)
      if (far >= 1 || far < 1e-4) continue
      local.x /= far
      local.z /= far
      point.copy(local.add(center)).applyMatrix4(out)
    }
  }

  /** A place and a turn of the gun's frame. */
  const newPose = (): { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
  const stowed = newPose(), aside = newPose(), now = newPose()
  const basis = new THREE.Matrix4(), muzzle = new THREE.Vector3(), up = new THREE.Vector3(), way = new THREE.Vector3(), centre = new THREE.Vector3(), probe = new THREE.Vector3()
  /** The gun with its muzzle along `ahead` and its flank toward `out`, its middle at `at` (the chest joint's frame), into the body's space. */
  const lie = (ahead: readonly [number, number, number], out: readonly [number, number, number], at: readonly [number, number, number], into: { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }): void => {
    muzzle.set(...ahead).normalize()
    way.set(...out)
    way.addScaledVector(muzzle, -way.dot(muzzle)).normalize()
    up.crossVectors(way, muzzle)
    into.quaternion.setFromRotationMatrix(basis.makeBasis(muzzle, up, way)).premultiply(chestTurn)
    into.position.set(...at).applyMatrix4(chestAt).sub(centre.copy(middle).applyQuaternion(into.quaternion))
  }
  const heading = new THREE.Vector3()
  /** How far along `out` a point of the body's space goes to be `off` the skin of every part it is in: pushed to the nearest side instead, a barrel across the middle of the hips stayed there. */
  const leaves = (point: THREE_NS.Vector3, out: THREE_NS.Vector3, off: number): number => {
    let most = 0
    for (const { mesh, center, half: size, into } of flesh) {
      const margin = off + (mesh.name === 'skin:thoracic' ? plate : 0)
      local.copy(point).applyMatrix4(into).sub(center)
      if (Math.abs(local.y) > size.y + margin) continue
      heading.copy(point).add(out).applyMatrix4(into).sub(center).sub(local)
      const x = local.x / (size.x + margin), z = local.z / (size.z + margin), dx = heading.x / (size.x + margin), dz = heading.z / (size.z + margin)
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
    if (where === 'back') {
      // muzzle down across the back toward the support side, the butt behind the firing shoulder
      lie([-firing * 0.38, -0.92, 0], [0, 0, -firing], [0, top * 0.35, back - 0.03], stowed)
      clear(stowed, outWay.set(0, 0, -1).applyQuaternion(chestTurn))
      lie([-firing * 0.2, -0.93, -0.45], [1, 0, 0], [firing * (wide + 0.22), top * 0.3, 0], aside)
    } else {
      lie([-firing * 0.42, -0.9, 0], [0, 0, firing], [0, top * 0.05, ahead + 0.03], stowed)
      clear(stowed, outWay.set(0, 0, 1).applyQuaternion(chestTurn))
      lie([-firing * 0.75, -0.55, 0.35], [0, 0, firing], [0, top * 0.35, ahead + 0.2], aside)
    }
  }

  const points = Array.from({ length: POINTS }, () => new THREE.Vector3())
  const worn = Array.from({ length: 7 }, () => new THREE.Vector3())
  const swivelA = new THREE.Vector3(), swivelB = new THREE.Vector3(), along = new THREE.Vector3()
  /** The strap over the shoulder of the firing side and across the face of the body the gun is not on. */
  const route = (where: SlingSide): void => {
    const { wide, front: ahead, back, top, low } = trunk
    const near = where === 'back' ? back : ahead, far = where === 'back' ? ahead : back
    const shoulder = firing * wide * 0.62
    worn[0]!.copy(swivelA)
    worn[1]!.set(-firing * (wide + 0.03), low + 0.02, 0).applyMatrix4(chestAt)
    worn[2]!.set(-firing * wide * 0.3, top * 0.35, far * 1.15).applyMatrix4(chestAt)
    worn[3]!.set(shoulder, top * 0.92, far * 0.9).applyMatrix4(chestAt)
    worn[4]!.set(shoulder, top + 0.04, 0).applyMatrix4(chestAt)
    worn[5]!.set(shoulder, top * 0.92, near * 0.9).applyMatrix4(chestAt)
    worn[6]!.copy(swivelB)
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

  let where: SlingSide = 'back'
  let progress = 0
  let goal = 0
  let seconds: number = LONG_GUN_CARRY.stow
  const released = { working: 0, support: 0 }
  const settleReleased = (): void => {
    released.working = eased(...LONG_GUN_CARRY.working, progress)
    released.support = eased(...LONG_GUN_CARRY.support, progress)
  }
  const inverse = new THREE.Quaternion(), turn = new THREE.Quaternion(), point = new THREE.Vector3(), from = new THREE.Vector3(), widthWay = new THREE.Vector3(), normal = new THREE.Vector3()
  const gunAt = new THREE.Vector3(), gunTurn = new THREE.Quaternion()
  const gun = newPose()

  return {
    get away() {
      return eased(0, 1, progress)
    },
    get side() {
      return where
    },
    get moving() {
      return progress === goal ? null : goal === 1 ? 'holster' : 'draw'
    },
    released,
    root: own,
    wornOn(next) {
      body = next
      chest = next.getObjectByName('thoracic') ?? null
      flesh.length = 0
      next.updateMatrixWorld(true)
      plate = next.getObjectByName('carry:vest') ? LONG_GUN_SLING.plate : 0
      next.traverse((node) => {
        const mesh = node as THREE_NS.Mesh
        if (!mesh.isMesh || !FLESH.test(mesh.name)) return
        mesh.geometry.computeBoundingBox()
        const bounds = mesh.geometry.boundingBox!
        flesh.push({ mesh, center: bounds.getCenter(new THREE.Vector3()), half: bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5), into: new THREE.Matrix4(), out: new THREE.Matrix4() })
      })
      const skin = flesh.find(({ mesh }) => mesh.name === 'skin:thoracic')
      if (!chest || !skin) return
      chest.updateWorldMatrix(true, false)
      mat.copy(chest.matrixWorld).invert().multiply(skin.mesh.matrixWorld)
      const bounds = skin.mesh.geometry.boundingBox!.clone().applyMatrix4(mat)
      trunk.wide = (bounds.max.x - bounds.min.x) / 2
      trunk.front = bounds.max.z
      trunk.back = bounds.min.z
      trunk.top = bounds.max.y
      trunk.low = bounds.min.y
    },
    stow(side, time) {
      if (!chest || progress !== 0 || goal !== 0) return false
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
      where = side
      progress = goal = 1
      settleReleased()
      return true
    },
    update(dt) {
      if (progress === goal) return
      progress = goal > progress ? Math.min(goal, progress + dt / seconds) : Math.max(goal, progress - dt / seconds)
      settleReleased()
    },
    carry(hand, gun) {
      if (progress <= 0 || !chest) return
      read()
      lay2(where)
      gun.getWorldPosition(gunAt)
      gun.getWorldQuaternion(gunTurn)
      // out of the hands, out past the body, and into its place
      if (progress < 0.5) {
        const k = eased(0, 0.5, progress)
        now.position.lerpVectors(gunAt, aside.position, k)
        now.quaternion.slerpQuaternions(gunTurn, aside.quaternion, k)
      } else {
        const k = eased(0.5, 1, progress)
        // the middle of the gun goes round: a straight line from beside the body to behind it cuts the flank
        from.copy(middle).applyQuaternion(aside.quaternion).add(aside.position)
        point.copy(middle).applyQuaternion(stowed.quaternion).add(stowed.position)
        now.quaternion.slerpQuaternions(aside.quaternion, stowed.quaternion, k)
        normal.copy(from).add(point).multiplyScalar(0.5)
        normal.x += firing * 0.1 * (where === 'back' ? 1 : 0)
        normal.z += where === 'back' ? -0.08 : 0.08
        now.position.copy(from).multiplyScalar((1 - k) * (1 - k)).addScaledVector(normal, 2 * k * (1 - k)).addScaledVector(point, k * k).sub(centre.copy(middle).applyQuaternion(now.quaternion))
      }
      // on the way it keeps off the trunk and the legs, away from the middle of the body
      outWay.copy(middle).applyQuaternion(now.quaternion).add(now.position).sub(chestPlace)
      outWay.y = 0
      from.copy(now.position)
      clear(now, outWay.normalize())
      now.position.lerpVectors(from, now.position, Math.min(1, 6 * progress * (1 - progress)))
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
      const slung = eased(0.3, 0.9, progress)
      swivelA.copy(front).applyQuaternion(gun.quaternion).add(gun.position)
      swivelB.copy(rear).applyQuaternion(gun.quaternion).add(gun.position)
      route(where)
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
        // worn, the webbing draws tight on what it goes round
        if (slung > 0) for (let i = 1; i < POINTS - 1; i++) points[i]!.lerp(along.addVectors(points[i - 1]!, points[i + 1]!).multiplyScalar(0.5), 0.45 * slung)
        for (let i = 1; i < POINTS - 1; i++) pushOut(points[i]!, off)
      }
      inverse.copy(gun.quaternion).invert()
      chestPlace.setFromMatrixPosition(chestAt)
      for (let i = 0; i < POINTS; i++) {
        const p = points[i]!
        along.subVectors(points[Math.min(POINTS - 1, i + 1)]!, points[Math.max(0, i - 1)]!)
        // the flat of the strap lies on the trunk: its breadth across its own way and the way out of the body
        normal.subVectors(p, chestPlace)
        normal.y = 0
        widthWay.crossVectors(along, normal).normalize().multiplyScalar(half)
        for (const edge of [-1, 1] as const) {
          point.copy(p).addScaledVector(widthWay, edge)
          // its edges are as much the strap as its middle
          if (i > 0 && i < POINTS - 1) pushOut(point, off)
          point.sub(gun.position).applyQuaternion(inverse)
          vertices.setXYZ(i * 2 + (edge + 1) / 2, point.x, point.y, point.z)
        }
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
