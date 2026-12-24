import type * as THREE_NS from 'three'
import type { SeamWorld } from '@adatechnology/game-physics'

import { dropLoose, spawnLoose } from '../engine-loose'
import type { LooseBody, LooseCollider } from '../engine-loose'

type Three = typeof THREE_NS
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
export const GRAVITY = 9.81
/** Seconds a thing lies on the ground before it is gone: where the engine left it, and (with no engine, where it would walk with the body it is drawn on) not for long. */
const LIES = { inWorld: 15, onBody: 2.5 } as const
/** A fall slower than this is not heard, metres a second. */
const LOUD_FROM = 0.5

/** Where the pieces fall. */
export interface LooseWorld {
  /** The physics world; null: none is lent. */
  world(): SeamWorld | null
  /** What the gun is placed in (a body's root): the frame its places and the pieces' are given in. */
  space(): THREE_NS.Object3D | null
}

/**
 * A thing let go of (a case, a magazine, a speed loader). In a host's physics world it is a loose body of it (`engine-loose.ts`): it bounces, rolls and stays where it stopped, whoever dropped it
 * walking on. With none, it is drawn along the path of its fall and lies on the ground at height 0 of the space it was let go in. The object is a child of the gun's model.
 */
export interface Falling {
  readonly object: THREE_NS.Object3D
  leave(from: Frame, velocity: THREE_NS.Vector3, spin: number): void
  /** Moves it on; the speed it comes down with on the step it lands, else 0. */
  update(dt: number): number
  /** Lays it where it is now, given the inverse of the gun's place. */
  lay(gunInverse: Frame): void
  dispose(): void
}

export interface FallingOptions {
  /** The height its middle line lies at, metres. */
  readonly radius: number
  /** Its long axis in its own frame. */
  readonly along?: readonly [number, number, number]
  /** Its body in the physics world, asked as it is let go. */
  readonly collider: () => LooseCollider
  readonly loose?: LooseWorld
}

export const createFalling = (THREE: Three, object: THREE_NS.Object3D, { radius, along = [1, 0, 0], collider, loose }: FallingOptions): Falling => {
  const position = new THREE.Vector3(), velocity = new THREE.Vector3(), from = new THREE.Vector3(), quaternion = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const axis = new THREE.Vector3(0.4, 0.3, 1).normalize(), long = new THREE.Vector3(...along), flat = new THREE.Vector3(), way = new THREE.Vector3(), one = new THREE.Vector3()
  const toWorld = new THREE.Matrix4(), placed = new THREE.Matrix4()
  const pose = new Float64Array(7), speeds = new Float64Array(6)
  let spinning = 0, lying = 0, seconds = 0, falls = false
  let world: SeamWorld | null = null
  let body: LooseBody | null = null
  object.visible = false
  const space = (): THREE_NS.Matrix4 => {
    const holder = loose?.space()
    if (!holder) return toWorld.identity()
    holder.updateWorldMatrix(true, false)
    return toWorld.copy(holder.matrixWorld)
  }
  const drop = (): void => {
    if (world && body && world.has(body.id)) dropLoose(world, body)
    body = null
  }
  const readPose = (): void => {
    world!.readPose(body!.id, pose, 0)
    position.fromArray(pose, 0)
    quaternion.fromArray(pose, 3)
  }
  const landed = (speed: number): number => {
    falls = false
    return speed
  }
  return {
    object,
    leave(start, speed, spin) {
      drop()
      position.copy(start.position)
      quaternion.copy(start.quaternion)
      velocity.copy(speed)
      spinning = spin
      lying = seconds = 0
      falls = true
      object.visible = true
      world = loose?.world() ?? null
      if (!world) {
        from.copy(position)
        return
      }
      placed.compose(position, quaternion, one.setScalar(1)).premultiply(space()).decompose(position, quaternion, one)
      turn.setFromRotationMatrix(toWorld)
      body = spawnLoose(world, collider(), { position, rotation: quaternion, velocity: velocity.applyQuaternion(turn), spin: way.copy(axis).multiplyScalar(spin).applyQuaternion(turn) })
    },
    update(dt) {
      if (!object.visible) return 0
      if (world) {
        if (!body || !world.has(body.id)) {
          object.visible = false
          return 0
        }
        readPose()
        world.readVelocity(body.id, speeds, 0)
        const before = body.fallSpeed
        body.fallSpeed = Math.max(0, -speeds[1]!)
        lying += falls ? 0 : dt
        if (lying > LIES.inWorld) {
          drop()
          object.visible = false
        }
        return falls && before > LOUD_FROM && body !== null && body.fallSpeed < before / 2 ? landed(before) : 0
      }
      if (!falls) {
        lying += dt
        if (lying > LIES.onBody) object.visible = false
        return 0
      }
      seconds += dt
      position.copy(from).addScaledVector(velocity, seconds).y -= (GRAVITY * seconds ** 2) / 2
      quaternion.premultiply(turn.setFromAxisAngle(axis, spinning * dt))
      if (position.y > radius) return 0
      position.y = radius
      way.copy(long).applyQuaternion(quaternion)
      flat.copy(way).setY(0)
      if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0)
      quaternion.premultiply(turn.setFromUnitVectors(way, flat.normalize()))
      return landed(GRAVITY * seconds - velocity.y)
    },
    lay(gunInverse) {
      if (!object.visible) return
      if (body) placed.compose(position, quaternion, one.setScalar(1)).premultiply(space().invert()).decompose(object.position, object.quaternion, one)
      else {
        object.position.copy(position)
        object.quaternion.copy(quaternion)
      }
      object.position.applyQuaternion(gunInverse.quaternion).add(gunInverse.position)
      object.quaternion.premultiply(gunInverse.quaternion)
    },
    dispose: drop,
  }
}
