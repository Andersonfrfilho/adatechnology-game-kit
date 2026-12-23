import type * as THREE_NS from 'three'

type Three = typeof THREE_NS
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
export const GRAVITY = 9.81
/** Seconds a thing lies on the ground before it is gone: it is drawn as a child of the gun, and would walk with the body. */
const LIES = 2.5

/** A thing let go of (a case, a magazine, a speed loader): it falls, turns and lies on the ground at height 0 of the space it was let go in. The object is a child of the gun's model. */
export interface Falling {
  readonly object: THREE_NS.Object3D
  leave(from: Frame, velocity: THREE_NS.Vector3, spin: number): void
  /** Moves it on; the speed it comes down with on the step it lands, else 0. */
  update(dt: number): number
  /** Lays it where it is now, given the inverse of the gun's place. */
  lay(gunInverse: Frame): void
}

/** `radius`: the height its middle line lies at, metres. `along`: its long axis in its own frame. */
export const createFalling = (THREE: Three, object: THREE_NS.Object3D, radius: number, along: readonly [number, number, number] = [1, 0, 0]): Falling => {
  const position = new THREE.Vector3(), velocity = new THREE.Vector3(), quaternion = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const axis = new THREE.Vector3(0.4, 0.3, 1).normalize(), long = new THREE.Vector3(...along), flat = new THREE.Vector3(), way = new THREE.Vector3()
  let spinning = 0, lying = 0, falls = false
  object.visible = false
  return {
    object,
    leave(from, speed, spin) {
      position.copy(from.position)
      quaternion.copy(from.quaternion)
      velocity.copy(speed)
      spinning = spin
      lying = 0
      falls = true
      object.visible = true
    },
    update(dt) {
      if (!object.visible) return 0
      if (!falls) {
        lying += dt
        if (lying > LIES) object.visible = false
        return 0
      }
      velocity.y -= GRAVITY * dt
      position.addScaledVector(velocity, dt)
      quaternion.premultiply(turn.setFromAxisAngle(axis, spinning * dt))
      if (position.y > radius) return 0
      position.y = radius
      falls = false
      way.copy(long).applyQuaternion(quaternion)
      flat.copy(way).setY(0)
      if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0)
      quaternion.premultiply(turn.setFromUnitVectors(way, flat.normalize()))
      return -velocity.y
    },
    lay(gunInverse) {
      if (!object.visible) return
      object.position.copy(position).applyQuaternion(gunInverse.quaternion).add(gunInverse.position)
      object.quaternion.multiplyQuaternions(gunInverse.quaternion, quaternion)
    },
  }
}
